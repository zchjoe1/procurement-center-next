import type { CountryCode, HttpMethod, ServiceId } from "./data-geo"
import type { ManagedListId, PayeeId } from "./data-payees"
import type { ThreatSignal } from "./data-protections"

// ── Request templates ──

export type RequestTemplate = {
  key: string
  weight: number
  ips: string[]
  countries: CountryCode[]
  asns: number[]
  method: HttpMethod
  paths: string[]
  service: ServiceId
  userAgents: string[]
  botScore: [number, number]
  rate: [number, number]
  /** Who the action pays, or whose record it edits; absent, it has none. */
  payees?: PayeeId[]
  lists?: ManagedListId[]
  threats?: ThreatSignal[]
}

export const APPS = [
  "Margin Web/4.12 (Chrome 141; macOS)",
  "Margin Web/4.12 (Edge 141; Windows)",
  "Margin iOS/4.12 (iPhone; iOS 19)",
]

export const INTEGRATIONS = [
  "n8n/1.64 margin-node",
  "PayPal-Payouts/3.2",
  "Margin-API/2.4 key_ops",
]

export const CORE = ["US", "GB", "DE", "NL", "FR"] satisfies CountryCode[]

/** No money moves: a read, a grant, a sync. */
export const NO_AMOUNT: [number, number] = [0, 0]
/** One vendor bill: a week of an agency's hours or a month of a licence, as
 *  the Budgets page prices them. A month of these is Cash Flow's $23,000
 *  for vendors. */
export const VENDOR_BILL: [number, number] = [120, 2_400]
/** One sum, every time: a payment made on a schedule. */
export const exactly = (amount: number): [number, number] => [amount, amount]
