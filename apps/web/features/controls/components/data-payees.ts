import { type PersonId } from "./data-people"
import { DAY, HOUR, MINUTE, REFERENCE_MS } from "./data-world"

// ── Payees ──

/** A payee in Margin's vendor record, numbered as its other records are. */
export type PayeeId = string

type Payee = { id: PayeeId; name: string }

/** Everyone Margin pays. The first eight are the Budgets page's vendors,
 *  under their names there; the 1000s it pays on a schedule, the 2000s are
 *  held off, and the 3000s sit on a managed list. */
export const PAYEES: Payee[] = [
  { id: "VND-1001", name: "Brightline Payroll" },
  { id: "VND-1002", name: "Harbor Tower Properties" },
  { id: "VND-1003", name: "PayPal Payouts" },
  { id: "VND-1004", name: "Kestrel & Vale" },
  { id: "VND-1006", name: "Federal Tax Deposits" },
  { id: "VND-1008", name: "Northgate Insurance" },
  { id: "VND-1011", name: "Tillhaven" },
  { id: "VND-1017", name: "Ledgerbridge" },
  { id: "VND-1023", name: "Findmark" },
  { id: "VND-1029", name: "Panelmint" },
  { id: "VND-1036", name: "Ablewell" },
  { id: "VND-1042", name: "Stresswave Labs" },
  { id: "VND-1048", name: "Ines Laurent" },
  { id: "VND-1090", name: "Whitfield Audit" },
  { id: "VND-2008", name: "Ironwood Facilities" },
  { id: "VND-2011", name: "Larkfield Events" },
  { id: "VND-2017", name: "Northwind Freight" },
  { id: "VND-2030", name: "Quartz Legal" },
  { id: "VND-2041", name: "Marlow Supply" },
  { id: "VND-2054", name: "Delmar Imports" },
  { id: "VND-2063", name: "Halcyon Media" },
  { id: "VND-2075", name: "Summit Courier" },
  { id: "VND-2088", name: "Bluepeak Consulting" },
  { id: "VND-2092", name: "Pioneer Staffing" },
  { id: "VND-3002", name: "Volga Trade House" },
  { id: "VND-3005", name: "Caspian Shipping" },
  { id: "VND-3011", name: "Redwater Holdings" },
  { id: "VND-3014", name: "Nightjar Services" },
  { id: "VND-3020", name: "Lotus Bay Trading" },
  { id: "VND-3026", name: "Meridian Offshore" },
]

const PAYEE_NAME = new Map(PAYEES.map((payee) => [payee.id, payee.name]))

/** A payee's name; one no longer in the record keeps its number. */
export const payeeName = (id: PayeeId) => PAYEE_NAME.get(id) ?? id

export const isPayeeId = (value: unknown): value is PayeeId =>
  typeof value === "string" && PAYEE_NAME.has(value)

// ── Managed lists ──

export type ManagedListId = "sanctions" | "reported" | "highrisk"

export const MANAGED_LISTS: {
  id: ManagedListId
  label: string
  entries: number
  refreshedAt: number
}[] = [
  {
    id: "sanctions",
    label: "Sanctions lists",
    entries: 12870,
    refreshedAt: REFERENCE_MS - 12 * MINUTE,
  },
  {
    id: "reported",
    label: "Reported accounts",
    entries: 4120,
    refreshedAt: REFERENCE_MS - 47 * MINUTE,
  },
  {
    id: "highrisk",
    label: "High risk countries",
    entries: 23,
    refreshedAt: REFERENCE_MS - 3 * HOUR,
  },
]

export const MANAGED_LIST_LABEL = Object.fromEntries(
  MANAGED_LISTS.map((list) => [list.id, list.label])
) as Record<ManagedListId, string>

export const isManagedListId = (value: unknown): value is ManagedListId =>
  MANAGED_LISTS.some((list) => list.id === value)

// ── Payee lists ──

export type PayeeListId = "blocklist" | "allowlist"

export const PAYEE_LIST_CONFIG: Record<
  PayeeListId,
  { label: string; short: string }
> = {
  blocklist: { label: "Blocklist", short: "Blocked" },
  allowlist: { label: "Trusted List", short: "Trusted" },
}

/** A payee on one of the two lists, and why. */
export type PayeeEntry = {
  id: string
  list: PayeeListId
  payee: PayeeId
  note: string
  addedBy: PersonId
  addedAt: number
  expiresAt: number | null
}

export const SEED_ENTRIES: PayeeEntry[] = [
  {
    id: "pe-01",
    list: "blocklist",
    payee: "VND-2041",
    note: "Bank details changed twice in a week",
    addedBy: "dev",
    addedAt: REFERENCE_MS - 10 * HOUR - 15 * MINUTE,
    expiresAt: REFERENCE_MS + 7 * DAY - 10 * HOUR,
  },
  {
    id: "pe-02",
    list: "blocklist",
    payee: "VND-2017",
    note: "Duplicate of an existing payee",
    addedBy: "anika",
    addedAt: REFERENCE_MS - 2 * DAY,
    expiresAt: null,
  },
  {
    id: "pe-03",
    list: "blocklist",
    payee: "VND-2063",
    note: "Invoice fraud reported by AP",
    addedBy: "mira",
    addedAt: REFERENCE_MS - 4 * DAY,
    expiresAt: REFERENCE_MS + 3 * DAY,
  },
  {
    id: "pe-04",
    list: "blocklist",
    payee: "VND-2008",
    note: "Contract ended, payments returned",
    addedBy: "priya",
    addedAt: REFERENCE_MS - 9 * DAY,
    expiresAt: null,
  },
  {
    id: "pe-05",
    list: "blocklist",
    payee: "VND-2075",
    note: "Disputed invoices, on hold",
    addedBy: "anika",
    addedAt: REFERENCE_MS - 26 * HOUR,
    expiresAt: REFERENCE_MS + 2 * HOUR,
  },
  {
    id: "pe-06",
    list: "allowlist",
    payee: "VND-1001",
    note: "Payroll funding, two days before payday",
    addedBy: "james",
    addedAt: REFERENCE_MS - 120 * DAY,
    expiresAt: null,
  },
  {
    id: "pe-07",
    list: "allowlist",
    payee: "VND-1002",
    note: "Office rent, the same sum each month",
    addedBy: "dev",
    addedAt: REFERENCE_MS - 63 * DAY,
    expiresAt: null,
  },
  {
    id: "pe-08",
    list: "allowlist",
    payee: "VND-1090",
    note: "October close fees, agreed up front",
    addedBy: "mira",
    addedAt: REFERENCE_MS - 1 * DAY,
    expiresAt: REFERENCE_MS + 4 * DAY,
  },
  {
    id: "pe-09",
    list: "blocklist",
    payee: "VND-2092",
    note: "New payee, verification failed",
    addedBy: "james",
    addedAt: REFERENCE_MS - 3 * HOUR,
    expiresAt: REFERENCE_MS + 21 * HOUR,
  },
  {
    id: "pe-10",
    list: "blocklist",
    payee: "VND-2030",
    note: "Conflict of interest review",
    addedBy: "dev",
    addedAt: REFERENCE_MS - 6 * DAY,
    expiresAt: null,
  },
  {
    id: "pe-11",
    list: "blocklist",
    payee: "VND-2054",
    note: "Account closed by its bank",
    addedBy: "tomas",
    addedAt: REFERENCE_MS - 12 * DAY,
    expiresAt: null,
  },
  {
    id: "pe-12",
    list: "blocklist",
    payee: "VND-2088",
    note: "Requested by treasury",
    addedBy: "priya",
    addedAt: REFERENCE_MS - 45 * MINUTE,
    expiresAt: REFERENCE_MS + 40 * MINUTE,
  },
  {
    id: "pe-13",
    list: "blocklist",
    payee: "VND-2011",
    note: "Dormant, reactivated without review",
    addedBy: "anika",
    addedAt: REFERENCE_MS - 18 * DAY,
    expiresAt: null,
  },
  {
    id: "pe-14",
    list: "allowlist",
    payee: "VND-1003",
    note: "Contractor runs, checked per payee",
    addedBy: "james",
    addedAt: REFERENCE_MS - 200 * DAY,
    expiresAt: null,
  },
  {
    id: "pe-15",
    list: "allowlist",
    payee: "VND-1006",
    note: "Quarterly estimates, fixed schedule",
    addedBy: "tomas",
    addedAt: REFERENCE_MS - 90 * DAY,
    expiresAt: null,
  },
  {
    id: "pe-16",
    list: "allowlist",
    payee: "VND-1008",
    note: "Annual premium, renewal month",
    addedBy: "dev",
    addedAt: REFERENCE_MS - 5 * DAY,
    expiresAt: REFERENCE_MS + 25 * DAY,
  },
]
