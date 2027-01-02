import { type FilterQuery } from "@/components/reui/filters/filters-types"

/**
 * Margin's ledger trail, in the shape ReUI solution-dev-ops-2's audit log
 * reads, on the Dashboard's figures:
 * - every invoice, payment, dispute and closure in the last 30 days is the
 *   Dashboard's invoice queue as Receivables keeps it (`ALL_INVOICES`, built
 *   from the queue's `ORDERS`): same number, customer, amount and day;
 * - October's revenue lock is the KPI row's and the revenue chart's October;
 * - payment runs, payroll, rent and accruals fit the Cash Flow page's monthly
 *   cash out, the KPI row's burn;
 * - the people are Margin's team, and none wears a Dashboard buyer's face.
 * audit-log.test.tsx holds every tie.
 */
export type Outcome = "success" | "denied" | "failed"
export type Category = "invoice" | "payment" | "journal" | "banking" | "access"
/** The legal entity whose books an entry lands in. */
export type Environment = "us" | "uk" | "de"
/** The cost center an entry is charged to; DE GmbH has none yet. */
export type Cluster = "US-OPS" | "US-GTM" | "UK-OPS"
export type Source = "web" | "mobile" | "import" | "api" | "stripe"
export type ResourceType =
  | "invoice"
  | "run"
  | "gl"
  | "account"
  | "period"
  | "credential"
  | "role"
  | "card"
  | "rule"
  | "schedule"
export type AuthMethod = "sso_mfa" | "sso_device" | "oidc" | "service_key"
export type ReviewState = "needs_review" | "reviewed" | "not_required"
export type TimeRange = "1h" | "24h" | "7d" | "30d"

export type PersonId =
  "mira" | "james" | "anika" | "priya" | "tomas" | "marco" | "dev"
export type ServiceId = "n8n" | "paypal" | "stripe" | "supplier"
export type ActorId = PersonId | ServiceId
export type Team = "Finance" | "Revenue" | "Support" | "Growth" | "Platform"

export type Actor =
  | {
      id: PersonId
      kind: "human"
      name: string
      role: string
      team: Team
      /** A portrait URL; the initials show only while it loads. */
      avatar: string
      initials: string
      ip: string
    }
  | {
      id: ServiceId
      kind: "service"
      name: string
      role: "Service account"
      team: Team
      ip: string
    }

export type Resource = { type: ResourceType; name: string; id: string }

export type ChangeKey =
  | "runRelease"
  | "runCreate"
  | "ukPayroll"
  | "roleBinding"
  | "feedRotate"
  | "payoutMatch"
  | "revenueClose"
  | "rentSchedule"
  | "cardIssue"
  | "ruleTolerance"

export type ChangeDiff = {
  file: string
  language: "yaml" | "json"
  code: string
  /** CodeBlock line specs, "4,6" or "1-7". */
  added: string
  removed?: string
  /** Account numbers and tokens were masked before the change was written. */
  redacted?: boolean
}
// ── Journals: the entries a person posts, adds and edits ──

/** Margin's chart of accounts, as far as its journals reach. */
export const GL_ACCOUNTS = [
  "1010 Operating cash",
  "1200 Accounts receivable",
  "1400 Prepaid expenses",
  "2010 Accounts payable",
  "2110 Accrued expenses",
  "2400 Deferred revenue",
  "4000 Revenue",
  "6120 Hosting",
  "6200 Contractors",
  "6300 Rent",
  "6400 Software",
  "6500 Marketing",
] as const
export type GlAccount = (typeof GL_ACCOUNTS)[number]

/** A manual journal: one debit, one credit, one amount. The entry's record is
 *  the account it debits. */
export type Journal = {
  /** "JE-4129". Numbers only grow, so a new entry never takes an old one's. */
  entry: string
  /** The ISO day it books to. */
  date: string
  debit: GlAccount
  credit: GlAccount
  /** In the entity's currency, to the cent. */
  amount: number
  /** What the entry is for, in the poster's words; it is the entry's summary. */
  memo: string
}
export type AuditEvent = {
  /** "TXN-9f3a21": the character after "TXN-" is always a digit. */
  id: string
  at: string
  actorId: ActorId
  action: string
  category: Category
  resource: Resource
  environment: Environment
  cluster?: Cluster
  source: Source
  ip: string
  authMethod: AuthMethod
  /** "ses_xxxxxx" for people, "wl_<name>" for workload identities. */
  sessionId: string
  requestId: string
  traceId: string
  outcome: Outcome
  reason?: string
  summary: string
  changeKey?: ChangeKey
  /** A manual journal's lines; its Changes tab is drawn from them. */
  journal?: Journal
  reviewedBy?: PersonId
  reviewedAt?: string
  /** 供应商档案：由真实 supplier 数据映射；台账页事件不带此字段。 */
  supplier?: {
    id: string
    name: string
    grade: string
    designated: string
    /** 乐观锁版本号；编辑提交时带回，服务端不一致返回 409 */
    version: number
    certCount: number
    visitCount: number
    expiringSoon: number
    contact: string
    phone: string
    address: string
    materials: string
    /** 建档时间（ISO）。历史数据是 2026-12-07 基线，不是真实建档日 */
    createdAt: string
    /** 今年采购发票价税合计（分），按 purchase_invoice.ym 会计期间汇总 */
    yearSupplyCents: number
    /** 今年采购发票张数（按 invoice_no 去重） */
    yearInvoiceCount: number
    /** 今年供应过的材料名（按金额降序、去重）；无发票时为空数组 */
    yearMaterials: string[]
    /** 近 5 年各材料采购额（分），与 yearMaterials 同序；首屏摘要不传，打开抽屉时按需取 */
    yearMaterialAmounts?: { name: string; cents: number }[]
    /** 近 5 年（含今年）逐年供货额（分），年份倒序；无发票年份为 0；首屏摘要不传，按需取 */
    yearTotals?: { year: number; cents: number }[]
    /** 未被替代的 cert 明细，与资质页同一口径；首屏摘要不传，打开抽屉时按需取 */
    certs?: {
      id: number
      type: string
      name: string
      certNo: string
      expiryDate: string
      expired: boolean
      expiring: boolean
      filename: string
    }[]
    /** 过程资料（调查表/考察报告等）明细，与 certs 分开；打开抽屉时按需取 */
    surveys?: {
      id: number
      type: string
      name: string
      filename: string
    }[]
    /** 考察记录；首屏摘要不传，打开抽屉时按需取 */
    visits?: {
      id: number
      visitDate: string
      title: string
    }[]
    /** 年度评审表导入的「材料键 → 评定等级」，按供方 × 材料唯一 */
    materialGrades?: Record<string, { grade: string; year: number }>
  }
}

/** 供应商编辑接口成功后回传的最新字段（用于抽屉与表格即时回显）。 */
export type SupplierSaved = {
  id: string
  category: string
  status: string
  designated: string
  contact: string
  phone: string
  address: string
  materials: string
  version: number
}

export type SavedView = {
  id: string
  name: string
  query: FilterQuery
  builtIn: boolean
}
