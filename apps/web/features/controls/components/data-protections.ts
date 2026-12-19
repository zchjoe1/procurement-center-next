import { HOUR, REFERENCE_MS } from "./data-world"

// ── Protections ──

export type WafLevel = "low" | "medium" | "high"
export type TlsVersion = "1.2" | "1.3"

export type Protections = {
  waf: boolean
  wafLevel: WafLevel
  bots: boolean
  rateLimit: boolean
  attackMode: boolean
  tls: TlsVersion
}

export const SEED_PROTECTIONS: Protections = {
  waf: true,
  wafLevel: "medium",
  bots: true,
  rateLimit: true,
  attackMode: false,
  tls: "1.2",
}

export const WAF_LEVELS: { value: WafLevel; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
]

export const TLS_VERSIONS: { value: TlsVersion; label: string }[] = [
  { value: "1.2", label: "TLS 1.2" },
  { value: "1.3", label: "TLS 1.3" },
]

/** What anomaly screening can raise on an action. */
export type ThreatSignal = "duplicate" | "bank_change" | "split" | "new_payee"

export const THREAT_LABEL: Record<ThreatSignal, string> = {
  duplicate: "Duplicate payment",
  bank_change: "Changed bank details",
  split: "Split under the limit",
  new_payee: "First time payee",
}

/** The signals each screening sensitivity blocks. */
export const WAF_COVERAGE: Record<WafLevel, ThreatSignal[]> = {
  low: ["duplicate", "bank_change"],
  medium: ["duplicate", "bank_change", "split"],
  high: ["duplicate", "bank_change", "split", "new_payee"],
}

// ── Traffic ──

export type HourBucket = {
  start: number
  allowed: number
  challenged: number
  blocked: number
  /** The current hour, still filling. */
  partial?: boolean
  /** An incident the hour is remembered for. */
  note?: string
}

/** Allowed, held, blocked per hour, oldest first (15:00 UTC yesterday). The
 *  block's own day at a finance team's volume, so each column draws as it
 *  did: the same hours stand out for the same reason. */
// prettier-ignore
const HOURLY: [number, number, number][] = [
  [1038, 22, 31],  [1081, 24, 33],  [967, 146, 32],  [966, 78, 30],
  [895, 21, 27],   [806, 18, 24],   [702, 16, 22],   [591, 14, 19],
  [498, 13, 17],   [423, 11, 15],   [369, 10, 13],   [342, 44, 14],
  [317, 475, 52],  [341, 62, 339],  [397, 18, 41],   [488, 14, 18],
  [623, 16, 21],   [755, 19, 26],   [845, 20, 263],  [941, 22, 93],
  [1002, 23, 34],  [1052, 24, 35],  [1108, 25, 37],  [345, 8, 12],
]

const CURRENT_HOUR = REFERENCE_MS - (REFERENCE_MS % HOUR)

const HOUR_NOTES: Record<number, string> = {
  2: "Sessions from a new office network held until verified",
  12: "Password spraying on sign-in",
  13: "The spraying moved to embargoed countries",
  18: "Bulk export attempts by a scripted client",
}

export const TRAFFIC: HourBucket[] = HOURLY.map(
  ([allowed, challenged, blocked], index) => ({
    start: CURRENT_HOUR - (HOURLY.length - 1 - index) * HOUR,
    allowed,
    challenged,
    blocked,
    partial: index === HOURLY.length - 1 ? true : undefined,
    note: HOUR_NOTES[index],
  })
)
