// The block is an edge firewall; in Margin it stands in front of the ledger.
// A request is one action reaching the ledger from the web app, the mobile
// app, an API key or an integration. The block's names stay, so its files
// read like the original; what each one holds here:
//
//   method     the action's type: READ, POST, PAY, EDIT, GRANT, SYNC
//   path       the action, named as Transactions names it: payment_run.release
//   service    the entity whose books it lands in: US Inc, UK Ltd, DE GmbH
//   userAgent  the client that sent it: an app, an integration, a script
//   botScore   the session's trust score, 1 to 99; low is unrecognised
//   rate       the amount it moves, in whole US dollars; 0 moves no money
//   threats    the anomaly signals screening raised on it
//   waf        anomaly screening; bots, session trust; rateLimit, the amount
//              limit; attackMode, lockdown
//
//   lists      the managed payee lists the action's payee is on
//
// Addresses, countries, networks and TLS are what they were. The block's IP
// lists are payee lists here (2026-11-15, the developer's pick): an entry
// names a payee, an action carries the payee it pays, and the two lists are
// checked against that, not against the address it came from.
//
// The money is the Dashboard's (2026-11-16, the developer's request). Its
// KPI row has November at $131,000 of cash out and $2,410,000 on hand, and
// the pages built on it say what Margin pays: Cash Flow's lines, and the
// payment runs, rent and Stripe payout on Transactions. Every sum below
// fits that month, so no action here moves more than the company has to
// move; firewall.test.tsx holds each tie. See "Money" below.

// ── World ──

/** 2026-11-04 14:20:00 UTC: Margin's demo clock, the moment Transactions,
 *  the Dashboard and Receivables read as now, early in the October close. */
export const REFERENCE_MS = Date.UTC(2026, 10, 4, 14, 20, 0)

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

export const EDGE_NAME = "Production ledger"
export const RULES_FILENAME = "margin-control-rules.json"
export const LOG_FILENAME = "margin-control-log.csv"

/** One live action every 2.5 seconds while the log is following. */
export const TICK_MS = 2500
/** The newest actions the rule editor previews a draft against. */
export const RECENT_LIMIT = 160
export const LOG_LIMIT = 240

/** Sessions that score under this are held by session trust. */
export const BOT_THRESHOLD = 30

// ── Money ──
// Whole US dollars, each from a page that is already on the Dashboard's
// figures. The Dashboard is the reference: nothing there moved for this.

/** A payment release over this waits for sign-off: the sum a journal needs
 *  the Controller for on Transactions. */
export const HOLD_OVER = 25_000
/** The most one action may move before the amount limit refuses it. Twice
 *  the sign-off sum: over every payment Margin makes on a schedule, and
 *  well under the $131,000 the KPI row has going out in November. */
export const RATE_LIMIT = 50_000
/** One payroll funding, two a month: $52,000 of the $78,000 Cash Flow has
 *  for payroll in October. It sits just over the hold, which is why the
 *  payroll provider is on the trusted list. */
export const PAYROLL_FUNDING = 26_000
/** The office rent Transactions accrues each month, inside Cash Flow's
 *  $9,000 for rent and office. */
export const MONTHLY_RENT = 7_800
/** Transactions' contractor run PAY-311, six payouts through PayPal. */
export const CONTRACTOR_RUN = 11_480
/** Stripe's payout po_4kTz9 on Transactions, the month's card payments: no
 *  settlement check carries more. */
export const STRIPE_PAYOUT = 6_080
/** What a sweep could ask for at most: the KPI row's $2,410,000 on hand
 *  less the $2,200,000 Cash Flow keeps in reserve. */
export const CASH_ABOVE_RESERVE = 210_000

/** Live actions trace back to these; first seq the live clock produces. */
export const SEED_REQUEST_COUNT = 150
/** The seeded window: actions spread over the 30 minutes before now. */
export const SEED_WINDOW_MS = 30 * MINUTE
