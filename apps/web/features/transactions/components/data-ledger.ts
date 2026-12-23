import { type AuditEvent } from "./data-types"
import { type CurrencyCode } from "./data-constants"
import { ANCHOR_EVENTS } from "./data-anchor-events"
import { buildBackgroundEvents } from "./data-background"

export const formatMoney = (amount: number, currency: CurrencyCode) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount)

/** The whole ledger trail, newest first. */
export const EVENTS: AuditEvent[] = [
  ...ANCHOR_EVENTS,
  ...buildBackgroundEvents(),
].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
