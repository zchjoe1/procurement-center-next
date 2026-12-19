import { type Resource } from "./data-types"
import { REFERENCE_DATE } from "./data-constants"

export const ALNUM = "0123456789ABCDEFGHJKMNPQRSTVWXYZabcdefghjkmnpqrstvwxyz"
export const BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
export const HEX = "0123456789abcdef"
export const DIGITS = "0123456789"

/** Deterministic token from an integer seed (an xorshift walk, no Math.random). */
export function token(seed: number, length: number, alphabet: string) {
  let state = (Math.imul(seed + 1, 0x9e3779b1) ^ 0x5bd1e995) >>> 0
  let out = ""
  for (let k = 0; k < length; k++) {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    state >>>= 0
    out += alphabet[state % alphabet.length]
  }
  return out
}

/** A spread-out integer from a seed, for minutes of the day. */
export const hashOf = (seed: number) => Math.imul(seed + 1, 0x9e3779b1) >>> 0

/** "TXN-" and a digit, then five hex from the seed. */
export const eventId = (seed: number) =>
  `TXN-${1 + (seed % 9)}${hashOf(seed).toString(16).padStart(8, "0").slice(-5)}`

export const lower = (resource: Resource) => resource.name.toLowerCase()
export const MINUTE_MS = 60_000
export const HOUR_MS = 60 * MINUTE_MS
export const DAY_MS = 24 * HOUR_MS
export const REFERENCE_MS = Date.parse(REFERENCE_DATE)
export const isoOf = (ms: number) => new Date(ms).toISOString().replace(".000Z", "Z")
