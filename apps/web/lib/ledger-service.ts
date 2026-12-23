import type { Prisma } from "@prisma/client"

import { prisma } from "@/lib/db"

/**
 * 台账查询（合同 / 发票）。
 *
 * 从 NestJS 的 LedgerService 原样搬过来，只把 PrismaService 换成 Prisma 单例。
 * ⛔ 所有字段名与计算口径都不能动：前端 ledger-view / ledger-columns 已经按这套
 *    形状取值，改一个 key 就是表格空白。
 */

/** 合同状态码 → 中文。4/5/6 尚未定名，原样显示「状态X」而不是猜。 */
const CONTRACT_STATUS: Record<string, string> = {
  "0": "自由",
  "1": "生效",
  "2": "审批中",
  "3": "审批通过",
}
/** 发票状态码 → 中文。老版实测：2 集中在最近两天（新开票待审），3 横跨各月（已办结）。 */
const INVOICE_STATUS: Record<string, string> = {
  "0": "自由",
  "2": "正在审批",
  "3": "审批通过",
}

const statusZh = (map: Record<string, string>, code: unknown) => {
  const key = String(code ?? "").trim()
  if (!key) return "—"
  return map[key] ?? `状态${key}`
}

/** 合同/发票状态码 → 中文（导出 CSV 与列表同一口径）。 */
export const contractStatusZh = (code: unknown) => statusZh(CONTRACT_STATUS, code)
export const invoiceStatusZh = (code: unknown) => statusZh(INVOICE_STATUS, code)

/** 表头排序白名单：列名不能走参数，必须映射。 */
const CONTRACT_SORT: Record<string, string> = {
  billcode: "billcode",
  makedate: "makedate",
  name: "name",
  vendor: "vendorName",
  amount: "amountCents",
  status: "statusCode",
}
const INVOICE_SORT: Record<string, string> = {
  billcode: "billcode",
  billdate: "billdate",
  supplier: "supplierName",
  amount: "amountCents",
  status: "statusCode",
}

export type ListQuery = {
  page?: string
  pageSize?: string
  month?: string
  status?: string
  q?: string
  sort?: string
  dir?: string
}

/**
 * 台账按工号分权（老栈 2026-10-13 口径，2026-12-21 恢复到新栈）：
 *  - 所有人都必须绑定 NC 工号（users.nc_person）才能读台账，管理员不例外；
 *  - 只看见自己经手的：合同按制单人（maker_code/name/pk），发票按业务员（biz_code/name/pk）。
 * ⛔ person 为空串时不能直接拼等值条件：会匹配到经办人字段为空的行（发票 72 条 biz_code 空）
 *    变相看到别人的单据 —— 调用方必须先拦 needBind，这里再兜底返回空集。
 */
function cleanPerson(person: string): string {
  return String(person ?? "").trim()
}

function contractPersonWhere(person: string): Prisma.LedgerContractWhereInput {
  return {
    OR: [
      { makerCode: person },
      { makerName: person },
      { makerPk: person },
    ],
  }
}

function invoicePersonWhere(person: string): Prisma.LedgerInvoiceWhereInput {
  return {
    OR: [
      { bizCode: person },
      { bizName: person },
      { bizPk: person },
    ],
  }
}

/** 库里真实存在的会计期间（升序）—— 前端默认停在最后一个。 */
export async function ledgerMonths(): Promise<string[]> {
  // 合同与发票的期间并集：两边都有 2015-09 起的数据，但某月可能只在一本账里出现。
  const rows = await prisma.$queryRawUnsafe<{ month: string }[]>(
    `SELECT month FROM (
       SELECT DISTINCT month FROM ledger_contract WHERE month <> ''
       UNION
       SELECT DISTINCT month FROM ledger_invoice WHERE month <> ''
     ) ORDER BY month`
  )
  return rows.map((row) => row.month)
}

/**
 * 逐月合同 / 发票汇总，给仪表盘的月度对比图和 KPI 迷你趋势用。
 *
 * ⛔ 这个口径永远是全期间，不随 `month` 变 —— 图表是「看走势」的，
 *    跟着选中月缩成一个月就变成一根柱子，没有意义。
 */
export async function ledgerMonthly(person: string) {
  const p = cleanPerson(person)
  if (!p) return []
  const rows = await prisma.$queryRawUnsafe<
    {
      month: string
      c_n: number | bigint
      c_amt: number | bigint
      i_n: number | bigint
      i_amt: number | bigint
    }[]
  >(
    `SELECT month,
            SUM(c_n)   AS c_n,
            SUM(c_amt) AS c_amt,
            SUM(i_n)   AS i_n,
            SUM(i_amt) AS i_amt
       FROM (
              SELECT month, COUNT(*) AS c_n, SUM(amount_cents) AS c_amt, 0 AS i_n, 0 AS i_amt
                FROM ledger_contract
               WHERE month <> ''
                 AND (maker_code = ? OR maker_name = ? OR maker_pk = ?)
               GROUP BY month
              UNION ALL
              SELECT month, 0 AS c_n, 0 AS c_amt, COUNT(*) AS i_n, SUM(amount_cents) AS i_amt
                FROM ledger_invoice
               WHERE month <> ''
                 AND (biz_code = ? OR biz_name = ? OR biz_pk = ?)
               GROUP BY month
             )
      GROUP BY month
      ORDER BY month`,
    p,
    p,
    p,
    p,
    p,
    p
  )

  return rows.map((row) => ({
    month: row.month,
    contractN: Number(row.c_n ?? 0),
    contractCents: Number(row.c_amt ?? 0),
    invoiceN: Number(row.i_n ?? 0),
    invoiceCents: Number(row.i_amt ?? 0),
  }))
}

/**
 * 当月开票金额 TOP 供应商（发票口径）。
 *
 * ⛔ 只按**开票**排，不拿合同额算 —— 两个来源的供应商名不同源
 *    （发票 634 个名字 / 供应商档案 269 家，同名率有限），混排会误导。
 */
export async function ledgerTopSuppliers(
  month: string | undefined,
  person: string,
  limit = 6
) {
  const p = cleanPerson(person)
  if (!p) return []
  const conds = ["(biz_code = ? OR biz_name = ? OR biz_pk = ?)"]
  const args: (string | number)[] = [p, p, p]
  if (month) {
    conds.unshift("month = ?")
    args.unshift(month)
  }
  args.push(limit)
  const rows = await prisma.$queryRawUnsafe<
    { name: string; cents: number | bigint; n: number | bigint }[]
  >(
    `SELECT supplier_name AS name, SUM(amount_cents) AS cents, COUNT(*) AS n
       FROM ledger_invoice
      WHERE ${conds.join(" AND ")}
      GROUP BY supplier_name
      ORDER BY cents DESC
      LIMIT ?`,
    ...args
  )

  return rows.map((row) => ({
    name: row.name || "（未填供应商）",
    cents: Number(row.cents ?? 0),
    n: Number(row.n ?? 0),
  }))
}

/**
 * KPI 四卡 + 月度走势 + 供应商排行。
 *
 * ⛔ 必须与列表同口径：传了 month 就只统计该月，不传（搜索态）就是全期间。
 *    老版踩过「表上是 11 月、卡上算全年」的坑，这里是同一个约束。
 */
export async function ledgerSummary(
  month: string | undefined,
  person: string,
  status?: string
) {
  const p = cleanPerson(person)
  if (!p) {
    return {
      scope: month || "",
      months: await ledgerMonths(),
      contracts: { n: 0, amountCents: 0 },
      invoices: { n: 0, amountCents: 0 },
      contractByStatus: [],
      monthly: [],
      topSuppliers: [],
    }
  }
  const base = {
    ...(month ? { month } : {}),
    ...(status ? { statusCode: status } : {}),
  }
  const contractWhere: Prisma.LedgerContractWhereInput = {
    ...base,
    AND: [contractPersonWhere(p)],
  }
  const invoiceWhere: Prisma.LedgerInvoiceWhereInput = {
    ...base,
    AND: [invoicePersonWhere(p)],
  }

  const [contractAgg, invoiceAgg, byStatus, months, monthly, suppliers] =
    await Promise.all([
      prisma.ledgerContract.aggregate({
        where: contractWhere,
        _count: true,
        _sum: { amountCents: true },
      }),
      prisma.ledgerInvoice.aggregate({
        where: invoiceWhere,
        _count: true,
        _sum: { amountCents: true },
      }),
      prisma.ledgerContract.groupBy({
        by: ["statusCode"],
        where: contractWhere,
        _count: true,
      }),
      ledgerMonths(),
      ledgerMonthly(p),
      ledgerTopSuppliers(month, p),
    ])

  return {
    scope: month || "",
    months,
    contracts: {
      // 金额在库里是 BigInt（分），出参必须转 Number：最大 3.27e9，安全
      // ⛔ 工程 target 低于 ES2020，不能写 0n 字面量，用 BigInt(0)
      n: contractAgg._count,
      amountCents: Number(contractAgg._sum.amountCents ?? BigInt(0)),
    },
    invoices: {
      n: invoiceAgg._count,
      amountCents: Number(invoiceAgg._sum.amountCents ?? BigInt(0)),
    },
    contractByStatus: byStatus
      .map((row) => ({
        code: row.statusCode,
        label: statusZh(CONTRACT_STATUS, row.statusCode),
        n: row._count,
      }))
      .sort((a, b) => b.n - a.n),
    monthly,
    topSuppliers: suppliers,
  }
}

/** 合同台账列表（只列当前登录人工号经手的）。 */
export async function ledgerContracts(query: ListQuery, person: string) {
  const { page, skip, take } = pageArgs(query)
  const p = cleanPerson(person)
  if (!p) {
    return { rows: [], total: 0, page, pageSize: take, pages: 1 }
  }
  const where: Prisma.LedgerContractWhereInput = {
    ...(query.month ? { month: String(query.month) } : {}),
    ...(query.status ? { statusCode: String(query.status) } : {}),
    ...(query.q
      ? {
          OR: [
            { billcode: { contains: String(query.q) } },
            { name: { contains: String(query.q) } },
            { vendorName: { contains: String(query.q) } },
          ],
        }
      : {}),
    AND: [contractPersonWhere(p)],
  }
  const orderBy = orderByFor(
    query,
    CONTRACT_SORT,
    "makedate"
  ) as Prisma.LedgerContractOrderByWithRelationInput[]

  const [rows, total] = await Promise.all([
    prisma.ledgerContract.findMany({ where, orderBy, skip, take }),
    prisma.ledgerContract.count({ where }),
  ])

  const att = await attachmentCounts(
    "contract",
    rows.map((row) => row.billcode)
  )

  return {
    rows: rows.map((row) => ({
      pk: row.pk,
      billcode: row.billcode,
      makedate: row.makedate,
      name: row.name,
      // 金额 BigInt → Number（分）
      amountCents: Number(row.amountCents),
      statusCode: row.statusCode,
      status: statusZh(CONTRACT_STATUS, row.statusCode),
      vendorName: row.vendorName,
      month: row.month,
      makerName: row.makerName,
      payTerm: row.payTerm,
      buyMethod: row.buyMethod,
      payProtocol: row.payProtocol,
      attCount: att.get(row.billcode) ?? 0,
    })),
    total,
    page,
    pageSize: take,
    pages: Math.max(1, Math.ceil(total / take)),
  }
}

/** 发票台账列表（只列当前登录人工号经手的）。 */
export async function ledgerInvoices(query: ListQuery, person: string) {
  const { page, skip, take } = pageArgs(query)
  const p = cleanPerson(person)
  if (!p) {
    return { rows: [], total: 0, page, pageSize: take, pages: 1 }
  }
  const where: Prisma.LedgerInvoiceWhereInput = {
    ...(query.month ? { month: String(query.month) } : {}),
    ...(query.status ? { statusCode: String(query.status) } : {}),
    ...(query.q
      ? {
          OR: [
            { billcode: { contains: String(query.q) } },
            { supplierName: { contains: String(query.q) } },
          ],
        }
      : {}),
    AND: [invoicePersonWhere(p)],
  }
  const orderBy = orderByFor(
    query,
    INVOICE_SORT,
    "billdate"
  ) as Prisma.LedgerInvoiceOrderByWithRelationInput[]

  const [rows, total] = await Promise.all([
    prisma.ledgerInvoice.findMany({ where, orderBy, skip, take }),
    prisma.ledgerInvoice.count({ where }),
  ])

  const att = await attachmentCounts(
    "invoice",
    rows.map((row) => row.billcode)
  )

  return {
    rows: rows.map((row) => ({
      pk: row.pk,
      billcode: row.billcode,
      billdate: row.billdate,
      amountCents: Number(row.amountCents),
      statusCode: row.statusCode,
      status: statusZh(INVOICE_STATUS, row.statusCode),
      supplierName: row.supplierName,
      currency: row.currency,
      buyMethod: row.buyMethod,
      month: row.month,
      bizName: row.bizName,
      attCount: att.get(row.billcode) ?? 0,
    })),
    total,
    page,
    pageSize: take,
    pages: Math.max(1, Math.ceil(total / take)),
  }
}

/** 一页内所有单据的附件数量，一次查完，避免逐行发请求。 */
async function attachmentCounts(kind: string, billcodes: string[]) {
  const codes = [...new Set(billcodes.filter(Boolean))]
  const map = new Map<string, number>()
  if (codes.length === 0) return map

  const rows = await prisma.ledgerAttachment.groupBy({
    by: ["billcode"],
    where: { kind, billcode: { in: codes } },
    _count: true,
  })
  for (const row of rows) map.set(row.billcode, row._count)
  return map
}

function pageArgs(query: ListQuery) {
  const page = Math.max(1, Number(query.page) || 1)
  // 上限 200：一次拖太多行会让 BigInt 序列化和前端表格都难受
  const take = Math.min(200, Math.max(1, Number(query.pageSize) || 50))
  return { page, take, skip: (page - 1) * take }
}

function orderByFor(
  query: ListQuery,
  map: Record<string, string>,
  fallback: string
) {
  const key = map[String(query.sort ?? "")]
  const dir = String(query.dir ?? "desc").toLowerCase() === "asc" ? "asc" : "desc"
  // 第二排序键固定 billcode desc：主键值可能重复（合同有 30 个重号），
  // 不加 tiebreaker 翻页会串行重复或漏行。
  if (!key) {
    return [{ [fallback]: dir }, { billcode: "desc" }]
  }
  return [{ [key]: dir }, { billcode: "desc" }]
}
