// ── Services, countries and networks ──

/** The legal entities, named as Transactions names them. */
export type ServiceId = "US Inc" | "UK Ltd" | "DE GmbH"

export const SERVICES: { id: ServiceId }[] = [
  { id: "US Inc" },
  { id: "UK Ltd" },
  { id: "DE GmbH" },
]

export const isServiceId = (value: unknown): value is ServiceId =>
  SERVICES.some((service) => service.id === value)

export type CountryCode =
  | "US"
  | "GB"
  | "DE"
  | "NL"
  | "FR"
  | "SG"
  | "BR"
  | "IN"
  | "VN"
  | "RU"
  | "KP"
  | "IR"
  | "CU"
  | "SY"

export const COUNTRIES: { code: CountryCode; name: string }[] = [
  { code: "US", name: "United States" },
  { code: "GB", name: "United Kingdom" },
  { code: "DE", name: "Germany" },
  { code: "NL", name: "Netherlands" },
  { code: "FR", name: "France" },
  { code: "SG", name: "Singapore" },
  { code: "BR", name: "Brazil" },
  { code: "IN", name: "India" },
  { code: "VN", name: "Vietnam" },
  { code: "RU", name: "Russia" },
  { code: "KP", name: "North Korea" },
  { code: "IR", name: "Iran" },
  { code: "CU", name: "Cuba" },
  { code: "SY", name: "Syria" },
]

export const COUNTRY_NAME = Object.fromEntries(
  COUNTRIES.map((country) => [country.code, country.name])
) as Record<CountryCode, string>

export const isCountryCode = (value: unknown): value is CountryCode =>
  COUNTRIES.some((country) => country.code === value)

/** Documentation ASNs (RFC 5398) with invented operator names. */
export const NETWORKS: Record<number, string> = {
  64496: "Harborline Fiber",
  64497: "Meridian Mobile",
  64498: "Stackpoint Hosting",
  64499: "Quartz Cloud",
  64500: "Northgate Transit",
  64501: "Margin HQ",
  64502: "Relay Exit Network",
  64503: "Keelson VPS",
}

/** What an action does to the ledger, as short as the verbs it replaces. */
export const HTTP_METHODS = [
  "READ",
  "POST",
  "PAY",
  "EDIT",
  "GRANT",
  "SYNC",
] as const
export type HttpMethod = (typeof HTTP_METHODS)[number]

export const isHttpMethod = (value: unknown): value is HttpMethod =>
  HTTP_METHODS.some((method) => method === value)
