import { prisma } from "./db"
import { bridgeGet } from "./nc-bridge"
import { invalidatePurchaseAnalysis } from "./purchase-analysis"
import { invalidateStarMap } from "./star-map"

/**
 * 采购发票增量同步：直连 NC 桥 /invoice，按月整月替换本地 purchase_invoice。
 *
 * 为什么是按月替换而不是按行 upsert：
 * - 老系统（ncsync.js）就是这么做的 —— NC 的发票会改金额/状态，整月替换
 *   能把已删除、已作废的行一并清掉；按行 upsert 会留下幽灵行。
 * - 桥单次查一个月约 0.3s（实测 130 头 / 2119 行），一次同步近 3 个月约 1s，
 *   整月替换的写库成本远低于全量 25 万行重导。
 *
 * 增量窗口：默认当月 + 前 2 个月（覆盖月初补录与跨月结算）；首次可通过
 * INVOICE_BACKFILL_FROM 指定起始月做历史回填。
 *
 * 口径对齐老系统：
 * - 状态只取 2,3（已批准）；新项目 purchase-analysis 的 BASE_FILTER 也只认这两个。
 * - 金额存「分」= 元 ×100 四舍五入；数量/单价存原文文本（单位混杂、单价可能是无限小数）。
 * - 头行价税合计与行金额合计不等时，按比例缩放并让最后一行吸收尾差（scaleArr）。
 * - 桥返回 0 张头的月份跳过删除，保留既有数据（2015–2017 手工 Excel 行）。
 */

export type InvoiceSyncResult = {
  ok: boolean
  rows: number
  message: string
  months: { ym: string; heads: number; lines: number; skipped: boolean }[]
}

type InvoicePayload = {
  head_count?: number
  total_mny?: string | number
  head_columns?: string[]
  head_zh_columns?: string[]
  heads?: (string | number | null)[][]
  body_columns?: string[]
  body_zh_columns?: string[]
  bodies?: (string | number | null)[][]
}

type Head = {
  pk: string
  no: string
  date: string
  ym: string
  total: number
  status: string
  supplier: string
  supplierPk: string
  currency: string
  method: string
}

type Line = {
  pk: string
  line: string
  code: string
  name: string
  spec: string
  qty: string
  netPrice: string
  taxPrice: string
  netAmount: number
  taxAmount: number
  totalAmount: number
  taxRate: string
  receiptNo: string
  orderNo: string
}

const str = (v: unknown) => String(v ?? "").trim()
const num = (v: unknown) => {
  const s = str(v).replace(/,/g, "")
  if (!s) return 0
  const n = Number(s)
  return Number.isFinite(n) ? n : 0
}
/** 元 → 分，四舍五入掉浮点噪声。 */
const cents = (v: number) => Math.round(v * 100)

function indexOf(zh: string[] | undefined, columns: string[] | undefined, name: string) {
  // 桥的 head 有 zh 映射，body 的 columns 本身就是中文名（无 zh_columns）。
  const source = zh?.length ? zh : columns ?? []
  const i = source.indexOf(name)
  if (i < 0) throw new Error(`NC 桥 /invoice 缺列「${name}」（视图可能已改名）`)
  return i
}

function parseHeads(payload: InvoicePayload): Head[] {
  const hIndex = (name: string) =>
    indexOf(payload.head_zh_columns, payload.head_columns, name)
  const cols = {
    pk: hIndex("发票PK"),
    no: hIndex("发票单号"),
    date: hIndex("日期"),
    total: hIndex("价税合计"),
    status: hIndex("状态"),
    supplier: hIndex("供应商名称"),
    supplierPk: hIndex("供应商PK"),
    currency: hIndex("币种"),
    method: hIndex("采购方式"),
  }
  return (payload.heads ?? []).map((row) => {
    const date = str(row[cols.date])
    return {
      pk: str(row[cols.pk]),
      no: str(row[cols.no]),
      date,
      ym: date.slice(0, 7),
      total: num(row[cols.total]),
      status: str(row[cols.status]),
      supplier: str(row[cols.supplier]),
      supplierPk: str(row[cols.supplierPk]),
      currency: str(row[cols.currency]),
      method: str(row[cols.method]),
    }
  })
}

function parseLines(payload: InvoicePayload): Map<string, Line[]> {
  const bIndex = (name: string) =>
    indexOf(payload.body_zh_columns, payload.body_columns, name)
  const cols = {
    pk: bIndex("发票PK"),
    line: bIndex("行号"),
    code: bIndex("物料编码"),
    name: bIndex("物料名称"),
    spec: bIndex("规格"),
    qty: bIndex("数量"),
    netPrice: bIndex("无税单价"),
    taxPrice: bIndex("含税单价"),
    netAmount: bIndex("不含税金额"),
    taxAmount: bIndex("含税金额"),
    taxRate: bIndex("税率"),
    receiptNo: bIndex("入库单号"),
    orderNo: bIndex("订单号"),
  }
  const map = new Map<string, Line[]>()
  for (const row of payload.bodies ?? []) {
    const pk = str(row[cols.pk])
    if (!pk) continue
    const line: Line = {
      pk,
      line: str(row[cols.line]),
      code: str(row[cols.code]),
      name: str(row[cols.name]),
      spec: str(row[cols.spec]),
      qty: str(row[cols.qty]),
      netPrice: str(row[cols.netPrice]),
      taxPrice: str(row[cols.taxPrice]),
      netAmount: num(row[cols.netAmount]),
      taxAmount: num(row[cols.taxAmount]),
      totalAmount: num(row[cols.taxAmount]),
      taxRate: str(row[cols.taxRate]),
      receiptNo: str(row[cols.receiptNo]),
      orderNo: str(row[cols.orderNo]),
    }
    const list = map.get(pk) ?? []
    list.push(line)
    map.set(pk, list)
  }
  return map
}

/** 按比例缩放行金额，最后一行吸收尾差，保证行合计 == 头金额。 */
function scaleAmounts(lines: Line[], headTotal: number) {
  if (!lines.length) return
  const sum = lines.reduce((acc, l) => acc + l.taxAmount, 0)
  const factor = sum > 0 && Math.abs(sum - headTotal) > 0.5 ? headTotal / sum : 1
  let acc = 0
  lines.forEach((line, i) => {
    const value =
      i === lines.length - 1
        ? +(headTotal - acc).toFixed(2)
        : +(line.taxAmount * factor).toFixed(2)
    line.totalAmount = value
    line.taxAmount = value
    acc += value
  })
  // 不含税金额按同一比例缩放，尾差落到最后一行。
  const netSum = lines.reduce((a, l) => a + l.netAmount, 0)
  let netAcc = 0
  lines.forEach((line, i) => {
    const value =
      i === lines.length - 1
        ? +(netSum * factor - netAcc).toFixed(2)
        : +(line.netAmount * factor).toFixed(2)
    line.netAmount = value
    netAcc += value
  })
}

/** 默认同步窗口：当月 + 前 2 个月。 */
export function defaultMonths(now = new Date()): string[] {
  const out: string[] = []
  for (let back = 2; back >= 0; back--) {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1)
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`)
  }
  return out
}

/** 首轮历史回填窗口（从 2015-09 到当月），仅供 INVOICE_BACKFILL_FROM 使用。 */
export function backfillMonths(fromYm: string, now = new Date()): string[] {
  const [fy, fm] = fromYm.split("-").map(Number)
  const out: string[] = []
  for (
    let d = new Date(fy, (fm || 1) - 1, 1);
    d <= now;
    d = new Date(d.getFullYear(), d.getMonth() + 1, 1)
  ) {
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`)
  }
  return out
}

function monthRange(ym: string) {
  const [y, m] = ym.split("-").map(Number)
  const next = new Date(y, m, 1) // m 是 1-based，Date 月是 0-based ⇒ 自然进到下月 1 日
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
  return { from: `${ym}-01`, to: fmt(next) }
}

/**
 * 同步指定月份。每轮独立事务：某个月失败不影响已完成的月份，
 * 也没有"先 DELETE 全部再 INSERT 失败 ⇒ 整表空"的风险。
 */
export async function syncInvoices(months: string[]): Promise<InvoiceSyncResult> {
  const report: InvoiceSyncResult["months"] = []
  let inserted = 0
  let nextId = ((await prisma.purchaseInvoice.aggregate({ _max: { id: true } }))._max.id ?? 0) + 1

  for (const ym of months) {
    try {
      const { from, to } = monthRange(ym)
      const payload = await bridgeGet<InvoicePayload>(
        `/invoice?type=purchase&from=${from}&to=${to}&status=2,3&detail=true`,
        120_000
      )
      const heads = parseHeads(payload)
      if (!heads.length) {
        // 桥 0 头 ⇒ 保留既有数据（2015–2017 手工 Excel 行）。
        report.push({ ym, heads: 0, lines: 0, skipped: true })
        continue
      }
      const linesByPk = parseLines(payload)
      const data: {
        id: number
        invoiceNo: string
        purchaseMethod: string
        invoiceDate: string
        ym: string
        supplier: string
        receiptNo: string
        materialCode: string
        materialName: string
        spec: string
        unit: string
        qty: string
        netUnitPrice: string
        taxUnitPrice: string
        localNetUnitPrice: string
        localTaxUnitPrice: string
        taxRateBp: number
        netAmountCents: number
        taxAmountCents: number
        totalAmountCents: number
        localNetAmountCents: number
        localTotalAmountCents: number
        orderNo: string
        sourceFile: string
        importBatch: string
        ncPk: string
        ncLine: string
        ncStatus: string
        ncSupplierPk: string
        src: string
      }[] = []

      for (const head of heads) {
        const lines = [...(linesByPk.get(head.pk) ?? [])]
        if (!lines.length) {
          // 无明细行也要留一张发票头，否则单据数会少。
          data.push({
            id: nextId++,
            invoiceNo: head.no,
            purchaseMethod: head.method,
            invoiceDate: head.date.slice(0, 10),
            ym: head.date.slice(0, 7) || ym,
            supplier: head.supplier,
            receiptNo: "",
            materialCode: "",
            materialName: "",
            spec: "",
            unit: "",
            qty: "",
            netUnitPrice: "",
            taxUnitPrice: "",
            localNetUnitPrice: "",
            localTaxUnitPrice: "",
            taxRateBp: 0,
            netAmountCents: 0,
            taxAmountCents: 0,
            totalAmountCents: cents(head.total),
            localNetAmountCents: 0,
            localTotalAmountCents: cents(head.total),
            orderNo: "",
            sourceFile: "NC同步",
            importBatch: new Date().toISOString().slice(0, 19).replace("T", " "),
            ncPk: head.pk,
            ncLine: "0",
            ncStatus: head.status,
            ncSupplierPk: head.supplierPk,
            src: "nc",
          })
          continue
        }
        scaleAmounts(lines, head.total)
        for (const line of lines) {
          data.push({
            id: nextId++,
            invoiceNo: head.no,
            purchaseMethod: head.method,
            invoiceDate: head.date.slice(0, 10),
            ym: head.date.slice(0, 7) || ym,
            supplier: head.supplier,
            receiptNo: line.receiptNo,
            materialCode: line.code,
            materialName: line.name,
            spec: line.spec,
            unit: "", // 桥不提供单位，与老系统一致留空
            qty: line.qty,
            netUnitPrice: line.netPrice,
            taxUnitPrice: line.taxPrice,
            localNetUnitPrice: line.netPrice,
            localTaxUnitPrice: line.taxPrice,
            taxRateBp: Math.round(num(line.taxRate) * 100),
            netAmountCents: cents(line.netAmount),
            taxAmountCents: cents(line.taxAmount),
            totalAmountCents: cents(line.totalAmount),
            localNetAmountCents: cents(line.netAmount),
            localTotalAmountCents: cents(line.totalAmount),
            orderNo: line.orderNo,
            sourceFile: "NC同步",
            importBatch: new Date().toISOString().slice(0, 19).replace("T", " "),
            ncPk: head.pk,
            ncLine: line.line,
            ncStatus: head.status,
            ncSupplierPk: head.supplierPk,
            src: "nc",
          })
        }
      }

      // 整月替换：删旧行 + 分批插入放在同一事务里。
      await prisma.$transaction(async (tx) => {
        await tx.purchaseInvoice.deleteMany({
          where: { OR: [{ ym }, { invoiceDate: { startsWith: `${ym}-` } }] },
        })
        for (let i = 0; i < data.length; i += 1000) {
          await tx.purchaseInvoice.createMany({ data: data.slice(i, i + 1000) })
        }
      })
      inserted += data.length
      report.push({ ym, heads: heads.length, lines: data.length, skipped: false })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        ok: false,
        rows: inserted,
        message: `${ym} 同步失败：${message}`,
        months: report,
      }
    }
  }
  // 发票落库后清采购分析缓存：否则 5min TTL 内页面仍显示旧报表（改了数据不刷新）。
  if (inserted > 0) {
    invalidatePurchaseAnalysis()
    invalidateStarMap()
  }
  return {
    ok: true,
    rows: inserted,
    message: `${months.length} 个月同步完成，共 ${inserted} 行`,
    months: report,
  }
}

/** 调度器入口：默认近 3 个月，可用 INVOICE_BACKFILL_FROM 做一次性历史回填。 */
export async function syncInvoicesJob(): Promise<{
  ok: boolean
  message: string
}> {
  const from = process.env.INVOICE_BACKFILL_FROM
  const months = from ? backfillMonths(from) : defaultMonths()
  const result = await syncInvoices(months)
  return { ok: result.ok, message: result.message }
}
