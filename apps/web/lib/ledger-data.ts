/**
 * 台账取数（服务端首屏 + 客户端翻页共用同一套形状）。
 *
 * 原先首屏走 `fetch(QUALITY_API_URL/api/ledger/*)`，NestJS 后端并入 Next 之后
 * 改成直接查 Prisma（查询逻辑在 lib/ledger-service，路由与页面共用一份）。
 * 首屏在这里取，之后翻页/筛选走 `/api/ledger/*`。
 */

import { ledgerContracts, ledgerSummary } from "@/lib/ledger-service"

export type LedgerMonthly = {
  month: string
  contractN: number
  contractCents: number
  invoiceN: number
  invoiceCents: number
}

export type LedgerSupplier = {
  name: string
  cents: number
  n: number
}

export type LedgerSummary = {
  scope: string
  months: string[]
  contracts: { n: number; amountCents: number }
  invoices: { n: number; amountCents: number }
  contractByStatus: { code: string; label: string; n: number }[]
  /** 全部月份逐月汇总（图表口径），不随 scope 变。 */
  monthly: LedgerMonthly[]
  /** 当月开票 TOP 供应商；全期间口径时是整本账的 TOP。 */
  topSuppliers: LedgerSupplier[]
}

export type ContractRow = {
  pk: string
  billcode: string
  makedate: string
  name: string
  amountCents: number
  statusCode: string
  status: string
  vendorName: string
  month: string
  makerName: string
  payTerm: string
  buyMethod: string
  payProtocol: string
  attCount: number
}

export type InvoiceRow = {
  pk: string
  billcode: string
  billdate: string
  amountCents: number
  statusCode: string
  status: string
  supplierName: string
  currency: string
  buyMethod: string
  month: string
  bizName: string
  attCount: number
}

export type LedgerPage<T> = {
  rows: T[]
  total: number
  page: number
  pageSize: number
  pages: number
}

/**
 * 首屏：汇总 + 最新月的合同页。月份列表由汇总下发，避免两次往返。
 *
 * ⛔ 首屏的 KPI 必须和表格同口径：表格给的是「最新月」，卡上就不能是全期间。
 *    先取一次全期间只为拿 months 列表，再按最新月取一份真正的汇总 ——
 *    否则一进页面就是「卡上 67 亿（全年）、表里 78 条（当月）」，
 *    而卡片底下还写着那个月份。客户端不会自愈：ledger-view 的 firstRun
 *    会跳过首屏那次重新取数。
 */
export async function getLedgerInitial(ncPerson: string) {
  const person = String(ncPerson || "").trim()
  // 未绑 NC 工号 ⇒ 不给任何数据，页面显示绑定引导（管理员不例外）。
  if (!person) {
    return {
      needBind: true as const,
      summary: {
        scope: "",
        months: [],
        contracts: { n: 0, amountCents: 0 },
        invoices: { n: 0, amountCents: 0 },
        contractByStatus: [],
        monthly: [],
        topSuppliers: [],
      } satisfies LedgerSummary,
      month: "",
      contracts: {
        rows: [],
        total: 0,
        page: 1,
        pageSize: 50,
        pages: 1,
      } as LedgerPage<ContractRow>,
    }
  }
  const overview = await ledgerSummary(undefined, person)
  const months = overview.months
  const month = months.length ? months[months.length - 1] : ""

  const [summary, contracts] = await Promise.all([
    month ? ledgerSummary(month, person) : Promise.resolve(overview),
    ledgerContracts(
      {
        page: "1",
        pageSize: "50",
        ...(month ? { month } : {}),
      },
      person
    ),
  ])

  return {
    needBind: false as const,
    summary: summary as LedgerSummary,
    month,
    contracts: contracts as LedgerPage<ContractRow>,
  }
}

export type LedgerInitial = Awaited<ReturnType<typeof getLedgerInitial>>
