import { prisma } from "./db"
import { bridgeGet } from "./nc-bridge"

/**
 * 合同/发票台账同步：直连 NC 桥，整月替换本地 ledger_contract / ledger_invoice。
 *
 * 移植老项目 lib/ledger.js 的 ledger-sync（生产跑了 351 轮）：
 * - 窗口 = 上月 + 当月（LEDGER_MONTHS_PINNED 可钉死），逐月独立处理；
 * - 合同桥 /contract?month=&detail=1，发票桥 /invoice?month=；
 * - 写入按 pk upsert，成功后按 pk 删除"该月有、本次没返回"的行（NC 删单/挪月）；
 * - 合同按部门白名单过滤（桥 /contract 的 SQL 没有部门条件，必须显式钉死），
 *   发票的 dept_pk 桥不返回，沿用老系统写空串；
 * - 合同供应商名靠桥 /query 拉 bd_supplier 的 pk→name 映射补齐（桥 head 只给 cvendorid）。
 *
 * 附件表 ledger_attachment 是文件元数据，静态，不参与同步。
 * 供应商↔产地映射（老系统 supplier_origins）是另一块功能，这里不碰。
 *
 * 安全护栏（照抄老系统三条）：
 * 1) 只在抓取成功（没抛异常）时才做整月对账删除；
 * 2) 响应结构必须合法（head_columns 非空数组 + heads 是数组），桥抽风返回空壳时不清库；
 * 3) 删除严格限定在本次抓取的月份内，历史月份不受影响。
 */

const DEPT_PKS = String(
  process.env.LEDGER_DEPT_PK || "1001E4100000004H6J14,1001E4100000000006AP"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)

const VENDOR_SQL = "SELECT pk_supplier, name FROM bd_supplier WHERE nvl(dr,0)=0"

type Cell = string | number | null

type LedgerPayload = {
  head_columns?: string[]
  heads?: Cell[][]
  dept_pk?: string
  error?: string
}

type VendorPayload = {
  columns?: string[]
  rows?: Cell[][]
  truncated?: boolean
  total?: number
}

export type LedgerSyncResult = {
  ok: boolean
  months: string[]
  contracts: number
  invoices: number
  contractsPruned: number
  invoicesPruned: number
  vendors: number
  message: string
}

const globalSync = globalThis as unknown as { __ledgerSyncRunning?: boolean }

const cell = (row: Cell[], i: number) => String(row[i] ?? "").trim()
const monthOf = (date: string) => {
  const m = String(date || "").match(/^(\d{4})-(\d{2})/)
  return m ? `${m[1]}-${m[2]}` : ""
}
const cents = (value: Cell) => {
  const n = Number(String(value ?? "").replace(/,/g, ""))
  return BigInt(Number.isFinite(n) ? Math.round(n * 100) : 0)
}

/** 默认窗口：上月 + 当月，与老系统 rollingMonths 一致（跨月自动前移）。 */
export function rollingMonths(now = new Date()): string[] {
  const ym = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  return [ym(prev), ym(now)]
}

export function ledgerMonths(): string[] {
  const pinned = String(process.env.LEDGER_MONTHS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
  return pinned.length ? pinned : rollingMonths()
}

/** 供应商 pk → 名称。桥 /query 走缓存，实测 0.32s / 5652 行。 */
async function vendorNames(): Promise<Map<string, string>> {
  const payload = await bridgeGet<VendorPayload>(
    `/query?sql=${encodeURIComponent(VENDOR_SQL)}`
  )
  if (!Array.isArray(payload.columns) || !Array.isArray(payload.rows)) {
    throw new Error("NC 桥供应商映射结构异常（缺 columns/rows）")
  }
  if (payload.truncated === true) {
    throw new Error(`NC 桥供应商映射被截断：total=${payload.total}`)
  }
  const pkI = payload.columns.indexOf("pk_supplier")
  const nameI = payload.columns.indexOf("name")
  if (pkI < 0 || nameI < 0) {
    throw new Error("NC 桥供应商映射缺列 pk_supplier/name")
  }
  const map = new Map<string, string>()
  for (const row of payload.rows) {
    const pk = cell(row, pkI)
    if (pk) map.set(pk, cell(row, nameI))
  }
  return map
}

function indexOfColumns(columns: string[], name: string): number {
  const hits = columns.reduce<number[]>((acc, c, i) => (c === name ? [...acc, i] : acc), [])
  if (hits.length !== 1) {
    throw new Error(`台账桥列「${name}」命中 ${hits.length} 次（要求唯一）`)
  }
  return hits[0]
}

/** 单月同步，逐月独立。返回 { contracts, invoices, pruned... }。 */
async function syncMonth(
  month: string,
  vendors: Map<string, string>
): Promise<{
  contracts: number
  invoices: number
  contractsPruned: number
  invoicesPruned: number
}> {
  let contracts = 0
  let invoices = 0
  let contractsPruned = 0
  let invoicesPruned = 0

  // ---------- 合同 ----------
  try {
    const payload = await bridgeGet<LedgerPayload>(
      `/contract?month=${encodeURIComponent(month)}&detail=1`
    )
    const columns = payload.head_columns
    const heads = payload.heads
    if (Array.isArray(columns) && columns.length && Array.isArray(heads)) {
      const ix = (name: string) => indexOfColumns(columns, name)
      const iPk = ix("pk_ct_pu")
      const iDept = ix("depid")
      const iDate = ix("dmakedate")
      const keep: string[] = []
      const syncedAt = new Date().toISOString()

      for (const row of heads) {
        const pk = cell(row, iPk)
        if (!pk) continue
        const deptPk = cell(row, iDept)
        // 部门过滤与对账 keep 列表必须同口径，否则会把本部门单据对账删掉。
        if (!DEPT_PKS.includes(deptPk)) continue
        keep.push(pk)
        const makedate = cell(row, iDate)
        const vendorPk = cell(row, ix("cvendorid"))
        const data = {
          billcode: cell(row, ix("vbillcode")),
          makedate,
          name: cell(row, ix("ctname")),
          amountCents: cents(row[ix("ntotalorigmny")]),
          statusCode: cell(row, ix("fstatusflag")),
          vendorPk,
          // 桥 head 只给 pk；用 bd_supplier 映射补名，缺映射时保留空（不猜）。
          vendorName: vendors.get(vendorPk) ?? "",
          deptPk,
          month: monthOf(makedate),
          syncedAt,
          makerPk: cell(row, ix("billmaker")),
          makerName: cell(row, ix("maker_name")),
          makerCode: cell(row, ix("maker_code")),
          payTerm: cell(row, ix("pay_term")),
          buyMethod: cell(row, ix("buy_method")),
          payProtocol: cell(row, ix("pay_protocol")),
        }
        await prisma.ledgerContract.upsert({
          where: { pk },
          create: { pk, ...data },
          update: data,
        })
        contracts++
      }

      // 结构合法 + 抓取成功才删；范围严格限制在本月。
      const pruned = await prisma.ledgerContract.deleteMany({
        where: { month, pk: { notIn: keep } },
      })
      contractsPruned = pruned.count
    } else if (payload.error) {
      throw new Error(`合同 ${month}：${payload.error}`)
    } else {
      throw new Error(`合同 ${month}：桥响应结构异常（head_columns/heads 缺失）`)
    }
  } catch (error) {
    throw new Error(
      `合同 ${month}：${error instanceof Error ? error.message : String(error)}`
    )
  }

  // ---------- 发票 ----------
  try {
    const payload = await bridgeGet<LedgerPayload>(
      `/invoice?month=${encodeURIComponent(month)}`
    )
    const columns = payload.head_columns
    const heads = payload.heads
    if (Array.isArray(columns) && columns.length && Array.isArray(heads)) {
      const ix = (name: string) => indexOfColumns(columns, name)
      const iPk = ix("pk_invoice")
      const keep: string[] = []
      const syncedAt = new Date().toISOString()
      const deptPk = String(payload.dept_pk ?? "")

      for (const row of heads) {
        const pk = cell(row, iPk)
        if (!pk) continue
        keep.push(pk)
        const billdate = cell(row, ix("dbilldate"))
        const data = {
          billcode: cell(row, ix("vbillcode")),
          billdate,
          amountCents: cents(row[ix("ntotalorigmny")]),
          statusCode: cell(row, ix("fbillstatus")),
          supplierPk: cell(row, ix("pk_supplier")),
          supplierName: cell(row, ix("supplier_name")),
          currency: cell(row, ix("currency_name")),
          buyMethod: cell(row, ix("purchase_method")),
          month: monthOf(billdate),
          syncedAt,
          bizPk: cell(row, ix("pk_bizpsn")),
          bizName: cell(row, ix("biz_name")),
          bizCode: cell(row, ix("biz_code")),
          deptPk,
        }
        await prisma.ledgerInvoice.upsert({
          where: { pk },
          create: { pk, ...data },
          update: data,
        })
        invoices++
      }

      const pruned = await prisma.ledgerInvoice.deleteMany({
        where: { month, pk: { notIn: keep } },
      })
      invoicesPruned = pruned.count
    } else if (payload.error) {
      throw new Error(`发票 ${month}：${payload.error}`)
    } else {
      throw new Error(`发票 ${month}：桥响应结构异常（head_columns/heads 缺失）`)
    }
  } catch (error) {
    throw new Error(
      `发票 ${month}：${error instanceof Error ? error.message : String(error)}`
    )
  }

  return { contracts, invoices, contractsPruned, invoicesPruned }
}

/**
 * 跑一轮台账同步。months 省略时取默认窗口（上月+当月）。
 * 某月合同/发票失败时整月跳过（该月不做对账删除），其余月份继续。
 */
export async function syncLedger(months?: string[]): Promise<LedgerSyncResult> {
  if (globalSync.__ledgerSyncRunning) {
    return {
      ok: false,
      months: [],
      contracts: 0,
      invoices: 0,
      contractsPruned: 0,
      invoicesPruned: 0,
      vendors: 0,
      message: "台账同步已在运行",
    }
  }
  globalSync.__ledgerSyncRunning = true
  const window = months?.length ? months : ledgerMonths()
  const result: LedgerSyncResult = {
    ok: true,
    months: [],
    contracts: 0,
    invoices: 0,
    contractsPruned: 0,
    invoicesPruned: 0,
    vendors: 0,
    message: "",
  }

  try {
    // 供应商名映射失败不阻断合同/发票同步（ contractor vendorName 退化为老值/空）。
    let vendors = new Map<string, string>()
    try {
      vendors = await vendorNames()
      result.vendors = vendors.size
    } catch (error) {
      result.message += `供应商映射失败：${error instanceof Error ? error.message : String(error)}；`
    }

    for (const month of window) {
      try {
        const one = await syncMonth(month, vendors)
        result.contracts += one.contracts
        result.invoices += one.invoices
        result.contractsPruned += one.contractsPruned
        result.invoicesPruned += one.invoicesPruned
        result.months.push(month)
      } catch (error) {
        result.ok = false
        result.message += `${error instanceof Error ? error.message : String(error)}；`
      }
    }
    result.message += `${window.join("/")} 合同 ${result.contracts}、发票 ${result.invoices}`
    return result
  } finally {
    globalSync.__ledgerSyncRunning = false
  }
}

/** 调度器入口：只传默认窗口，不接收外部参数。 */
export async function syncLedgerJob() {
  const result = await syncLedger()
  return { ok: result.ok, message: result.message }
}

export function isLedgerSyncRunning(): boolean {
  return Boolean(globalSync.__ledgerSyncRunning)
}

export type LedgerSyncStatus = {
  running: boolean
  lastAt: string
  lastOkAt: string
  lastOk: boolean
  lastError: string
  lastMs: number
  runs: number
  months: string[]
}

/** 台账同步状态（手动 + 定时共用 job_state 的 ledger-sync 行）。 */
export async function ledgerSyncStatus(): Promise<LedgerSyncStatus> {
  const row = await prisma.jobState.findUnique({ where: { name: "ledger-sync" } })
  return {
    running: isLedgerSyncRunning(),
    lastAt: row?.lastAt ?? "",
    lastOkAt: row?.lastOkAt ?? "",
    lastOk: row?.status === "ok",
    lastError: row?.error ?? "",
    lastMs: row?.lastMs ?? 0,
    runs: row?.runs ?? 0,
    months: ledgerMonths(),
  }
}

/**
 * 手动触发一轮同步（火后不管的调用方负责 void 它）：
 * 跑完把结果写进 job_state 的 ledger-sync 行，前端轮询 sync-status 能感知完成/失败。
 */
export async function syncLedgerNow(): Promise<void> {
  const started = Date.now()
  let ok = false
  let message = ""
  try {
    const result = await syncLedger()
    ok = result.ok
    message = result.message
  } catch (error) {
    message = error instanceof Error ? error.message : String(error)
  }
  const finishedAt = new Date().toISOString()
  const error = ok ? "" : message.slice(0, 500)
  const status = ok ? "ok" : "warn"
  const lastMs = Date.now() - started
  try {
    await prisma.jobState.upsert({
      where: { name: "ledger-sync" },
      create: {
        name: "ledger-sync",
        lastAt: finishedAt,
        lastOkAt: ok ? finishedAt : "",
        status,
        lastMs,
        error,
        runs: 1,
      },
      update: {
        lastAt: finishedAt,
        ...(ok ? { lastOkAt: finishedAt } : {}),
        status,
        lastMs,
        error,
        runs: { increment: 1 },
      },
    })
  } catch (e) {
    console.warn(
      `[ledger-sync] 手动同步状态落库失败: ${e instanceof Error ? e.message : String(e)}`
    )
  }
}
