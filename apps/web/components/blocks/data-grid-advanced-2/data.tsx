/**
 * Store P&L demo data: 28 Fieldline stores with closed FY26 and FY25 results.
 * Rows hold raw line items only; profit, margins, ranks and monthly series
 * derive in store-metrics.ts. Customize: replace STORES with your finance API.
 */
import { type ComponentProps, type ReactNode } from "react"
import { Badge } from "@/components/reui/badge"

import { IconPlaceholder } from "./icon-placeholder"

export type CountryCode =
  "US" | "CA" | "MX" | "BR" | "GB" | "DE" | "FR" | "ES" | "JP" | "AU"

export type Region = "americas" | "emea" | "apac"

export type StoreFormat = "Flagship" | "Standard" | "Outlet"

export type StoreStatus = "Trading" | "Refit" | "Pre-opening"

export interface StoreManager {
  id: string
  name: string
  initials: string
  role: string
  avatar?: string
}

export interface Store {
  id: string
  name: string
  market: CountryCode
  /** A sub-region of the market and a state inside it, both named in GEO. */
  subregion: string
  state: string
  format: StoreFormat
  status: StoreStatus
  managerId: string
  /** ISO date the doors opened; null while the store is not open yet. */
  opened: string | null
  /** Pre-opening only: the ISO day the doors are planned to open. */
  plannedOpening?: string
  /** Selling floor in square metres. */
  area: number
  /** FY26 and FY25 net sales, USD. */
  sales: number
  priorSales: number
  /** FY26 net sales plan, USD; null when the store had none for the year. */
  plan: number | null
  /** Gross margin as a fraction of net sales. */
  grossMarginRate: number
  labor: number
  occupancy: number
  otherOpex: number
  /** FY25 operating profit, USD; negative for a loss. */
  priorProfit: number
  searchText: string
}

export const TOAST_SUCCESS_ICON = (
  <IconPlaceholder
    lucide="CircleCheckIcon"
    tabler="IconCircleCheck"
    hugeicons="CheckmarkCircle02Icon"
    phosphor="CheckCircleIcon"
    remixicon="RiCheckboxCircleLine"
    className="text-success size-4"
    aria-hidden="true"
  />
)

export const TOAST_ERROR_ICON = (
  <IconPlaceholder
    lucide="AlertCircleIcon"
    tabler="IconAlertCircle"
    hugeicons="AlertCircleIcon"
    phosphor="WarningCircleIcon"
    remixicon="RiErrorWarningLine"
    className="text-destructive size-4"
    aria-hidden="true"
  />
)

/** The closed fiscal year: October 2025 to September 2026. */
export const FY_LABEL = "FY26"
export const PRIOR_FY_LABEL = "FY25"
export const FY_RANGE = "Oct 2025 to Sep 2026"
export const FY_START_YEAR = 2025
/** Zero-based month index of October. */
export const FY_START_MONTH = 9
/** Fixed demo "today": the first week after the year closed. */
export const REPORT_DATE = "2026-10-05"

export const REGION_ORDER: Region[] = ["americas", "emea", "apac"]

export const REGION_LABEL: Record<Region, string> = {
  americas: "Americas",
  emea: "EMEA",
  apac: "APAC",
}

export const COUNTRY_ORDER: CountryCode[] = [
  "US",
  "CA",
  "MX",
  "BR",
  "GB",
  "DE",
  "FR",
  "ES",
  "JP",
  "AU",
]

export const COUNTRY_NAME: Record<CountryCode, string> = {
  US: "United States",
  CA: "Canada",
  MX: "Mexico",
  BR: "Brazil",
  GB: "United Kingdom",
  DE: "Germany",
  FR: "France",
  ES: "Spain",
  JP: "Japan",
  AU: "Australia",
}

export const COUNTRY_REGION: Record<CountryCode, Region> = {
  US: "americas",
  CA: "americas",
  MX: "americas",
  BR: "americas",
  GB: "emea",
  DE: "emea",
  FR: "emea",
  ES: "emea",
  JP: "apac",
  AU: "apac",
}

export interface Subregion {
  name: string
  states: string[]
}

export interface CountryGeo {
  /** What the market calls its states: Province, Prefecture, County. */
  stateNoun: string
  subregions: Subregion[]
}

/** One public sub-region scheme per market, with a few real states each. */
// prettier-ignore
export const GEO: Record<CountryCode, CountryGeo> = {
  US: { stateNoun: "State", subregions: [
    { name: "West", states: ["California", "Colorado", "Oregon", "Washington"] },
    { name: "Southwest", states: ["Arizona", "Texas"] },
    { name: "Midwest", states: ["Illinois", "Minnesota"] },
    { name: "Southeast", states: ["Florida", "Georgia"] },
    { name: "Northeast", states: ["Massachusetts", "New York"] },
  ] },
  CA: { stateNoun: "Province", subregions: [
    { name: "Western Canada", states: ["Alberta", "British Columbia"] },
    { name: "Central Canada", states: ["Ontario", "Quebec"] },
    { name: "Atlantic Canada", states: ["Nova Scotia"] },
  ] },
  MX: { stateNoun: "State", subregions: [
    { name: "North", states: ["Chihuahua", "Nuevo León"] },
    { name: "Central North", states: ["Jalisco"] },
    { name: "Central", states: ["Mexico City", "Querétaro"] },
    { name: "South", states: ["Yucatán"] },
  ] },
  BR: { stateNoun: "State", subregions: [
    { name: "Southeast", states: ["Minas Gerais", "Rio de Janeiro", "São Paulo"] },
    { name: "South", states: ["Paraná", "Rio Grande do Sul"] },
    { name: "Northeast", states: ["Bahia", "Pernambuco"] },
  ] },
  GB: { stateNoun: "County", subregions: [
    { name: "London", states: ["Greater London"] },
    { name: "North West", states: ["Greater Manchester", "Merseyside"] },
    { name: "South West", states: ["Bristol", "Wiltshire"] },
    { name: "Scotland", states: ["City of Edinburgh", "Glasgow City"] },
  ] },
  DE: { stateNoun: "State", subregions: [
    { name: "North", states: ["Hamburg", "Lower Saxony"] },
    { name: "South", states: ["Baden-Württemberg", "Bavaria"] },
    { name: "West", states: ["North Rhine-Westphalia"] },
    { name: "East", states: ["Berlin", "Saxony"] },
  ] },
  FR: { stateNoun: "Department", subregions: [
    { name: "Île-de-France", states: ["Hauts-de-Seine", "Paris"] },
    { name: "Auvergne-Rhône-Alpes", states: ["Haute-Savoie", "Isère", "Rhône"] },
    { name: "Provence-Alpes-Côte d'Azur", states: ["Alpes-Maritimes", "Bouches-du-Rhône"] },
  ] },
  ES: { stateNoun: "Province", subregions: [
    { name: "Community of Madrid", states: ["Madrid"] },
    { name: "Catalonia", states: ["Barcelona", "Girona"] },
    { name: "Andalusia", states: ["Málaga", "Seville"] },
  ] },
  JP: { stateNoun: "Prefecture", subregions: [
    { name: "Kanto", states: ["Kanagawa", "Tokyo"] },
    { name: "Chubu", states: ["Aichi", "Shizuoka"] },
    { name: "Kansai", states: ["Kyoto", "Osaka"] },
    { name: "Kyushu", states: ["Fukuoka"] },
  ] },
  AU: { stateNoun: "State", subregions: [
    { name: "Southeast", states: ["New South Wales", "Tasmania", "Victoria"] },
    { name: "Northeast", states: ["Queensland"] },
    { name: "West", states: ["Western Australia"] },
  ] },
}

export const subregionsOf = (market: CountryCode) =>
  GEO[market].subregions.map((subregion) => subregion.name)

export const statesOf = (market: CountryCode, subregion: string) =>
  GEO[market].subregions.find((item) => item.name === subregion)?.states ?? []

export const FORMAT_ORDER: StoreFormat[] = ["Flagship", "Standard", "Outlet"]

/** The format picker's cards: one glyph and one line each. */
export const FORMAT_DETAIL: Record<
  StoreFormat,
  { hint: string; icon: ReactNode }
> = {
  Flagship: {
    hint: "Landmark site",
    icon: (
      <IconPlaceholder
        lucide="StarIcon"
        tabler="IconStar"
        hugeicons="StarIcon"
        phosphor="StarIcon"
        remixicon="RiStarLine"
        aria-hidden="true"
      />
    ),
  },
  Standard: {
    hint: "High street",
    icon: (
      <IconPlaceholder
        lucide="StoreIcon"
        tabler="IconBuildingStore"
        hugeicons="Store01Icon"
        phosphor="StorefrontIcon"
        remixicon="RiStore2Line"
        aria-hidden="true"
      />
    ),
  },
  Outlet: {
    hint: "Past seasons",
    icon: (
      <IconPlaceholder
        lucide="TagIcon"
        tabler="IconTag"
        hugeicons="Tag01Icon"
        phosphor="TagIcon"
        remixicon="RiPriceTag3Line"
        aria-hidden="true"
      />
    ),
  },
}

/** A new store's planned gross margin, until it trades. */
export const FORMAT_GROSS_MARGIN: Record<StoreFormat, number> = {
  Flagship: 0.55,
  Standard: 0.52,
  Outlet: 0.39,
}

export const STATUS_ORDER: StoreStatus[] = ["Trading", "Refit", "Pre-opening"]

export const statusBadgeVariant: Record<
  StoreStatus,
  ComponentProps<typeof Badge>["variant"]
> = {
  Trading: "success-light",
  Refit: "warning-light",
  "Pre-opening": "info-light",
}

export const MANAGERS: StoreManager[] = [
  {
    id: "mgr_ms",
    name: "Mira Stone",
    avatar:
      "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=96&h=96&dpr=2&q=80",
    initials: "MS",
    role: "Area manager, US West",
  },
  {
    id: "mgr_aj",
    name: "Alex Johnson",
    avatar:
      "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=96&h=96&dpr=2&q=80",
    initials: "AJ",
    role: "Area manager, US South",
  },
  {
    id: "mgr_tp",
    name: "Theo Park",
    avatar:
      "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=96&h=96&dpr=2&q=80",
    initials: "TP",
    role: "Area manager, Canada",
  },
  {
    id: "mgr_ns",
    name: "Nina Santos",
    avatar:
      "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=96&h=96&dpr=2&q=80",
    initials: "NS",
    role: "Area manager, Latin America",
  },
  {
    id: "mgr_ew",
    name: "Emma Wilson",
    avatar:
      "https://images.unsplash.com/photo-1485893086445-ed75865251e0?w=96&h=96&dpr=2&q=80",
    initials: "EW",
    role: "Area manager, UK",
  },
  {
    id: "mgr_lg",
    name: "Leo Grant",
    avatar:
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=96&h=96&dpr=2&q=80",
    initials: "LG",
    role: "Area manager, Germany",
  },
  {
    id: "mgr_nv",
    name: "Nora Vale",
    avatar:
      "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=96&h=96&dpr=2&q=80",
    initials: "NV",
    role: "Area manager, France",
  },
  {
    id: "mgr_lo",
    name: "Lucia Ortega",
    initials: "LO",
    role: "Area manager, Spain",
  },
  {
    id: "mgr_dk",
    name: "David Kim",
    avatar:
      "https://images.unsplash.com/photo-1607990281513-2c110a25bd8c?w=96&h=96&dpr=2&q=80",
    initials: "DK",
    role: "Area manager, Japan",
  },
  {
    id: "mgr_sc",
    name: "Sarah Chen",
    avatar:
      "https://images.unsplash.com/photo-1519699047748-de8e457a634e?w=96&h=96&dpr=2&q=80",
    initials: "SC",
    role: "Area manager, Australia",
  },
]

export const MANAGER_BY_ID = new Map(
  MANAGERS.map((manager) => [manager.id, manager])
)

// 36^5 ids; the multiplier shares no factor with 2 or 3, so ids never repeat.
const ID_SPACE = 36 ** 5
export const storeId = (index: number) =>
  `stl_${(ID_SPACE + ((index * 7_919_993 + 104_729) % ID_SPACE)).toString(36).slice(1)}`

/** Accent-free lowercase, so "sao" finds São Paulo. */
export const foldText = (value: string) =>
  value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

/** The toolbar search haystack; rebuilt on every edit. Place names in it let
 *  "oregon" keep every Oregon store, and so its branch of the tree. */
export function searchTextOf(
  store: Pick<
    Store,
    "id" | "name" | "market" | "subregion" | "state" | "managerId" | "format"
  >
) {
  return foldText(
    [
      store.name,
      store.id,
      store.format,
      COUNTRY_NAME[store.market],
      store.market,
      store.subregion,
      store.state,
      MANAGER_BY_ID.get(store.managerId)?.name ?? "",
    ].join(" ")
  )
}

type StoreSeed = Omit<Store, "id" | "searchText">

// FY26 and FY25 line items in USD; operating profit is derived, never stored.
// prettier-ignore
const STORE_SEEDS: StoreSeed[] = [
  { name: "Portland Pearl", market: "US", subregion: "West", state: "Oregon", format: "Flagship", status: "Trading", managerId: "mgr_ms", opened: "2014-05-17", area: 1480, sales: 12_600_000, priorSales: 11_700_000, plan: 12_200_000, grossMarginRate: 0.556, labor: 1_991_000, occupancy: 1_323_000, otherOpex: 655_000, priorProfit: 2_668_000 },
  { name: "Seattle Ballard", market: "US", subregion: "West", state: "Washington", format: "Standard", status: "Trading", managerId: "mgr_ms", opened: "2017-03-04", area: 620, sales: 4_920_000, priorSales: 4_610_000, plan: 4_750_000, grossMarginRate: 0.528, labor: 841_000, occupancy: 581_000, otherOpex: 300_000, priorProfit: 788_000 },
  { name: "Miami Wynwood", market: "US", subregion: "Southeast", state: "Florida", format: "Standard", status: "Refit", managerId: "mgr_aj", opened: "2015-09-12", area: 700, sales: 3_380_000, priorSales: 4_250_000, plan: 3_700_000, grossMarginRate: 0.514, labor: 642_000, occupancy: 534_000, otherOpex: 237_000, priorProfit: 727_000 },
  { name: "Austin Eastside", market: "US", subregion: "Southwest", state: "Texas", format: "Standard", status: "Trading", managerId: "mgr_aj", opened: "2021-10-02", area: 540, sales: 4_050_000, priorSales: 3_520_000, plan: 3_700_000, grossMarginRate: 0.531, labor: 705_000, occupancy: 502_000, otherOpex: 235_000, priorProfit: 524_000 },
  { name: "Woodburn Outlet", market: "US", subregion: "West", state: "Oregon", format: "Outlet", status: "Trading", managerId: "mgr_ms", opened: "2018-06-23", area: 820, sales: 2_940_000, priorSales: 3_080_000, plan: 3_050_000, grossMarginRate: 0.392, labor: 417_000, occupancy: 273_000, otherOpex: 162_000, priorProfit: 363_000 },
  { name: "Vancouver Gastown", market: "CA", subregion: "Western Canada", state: "British Columbia", format: "Flagship", status: "Trading", managerId: "mgr_tp", opened: "2016-11-05", area: 1260, sales: 9_840_000, priorSales: 9_210_000, plan: 9_600_000, grossMarginRate: 0.548, labor: 1_633_000, occupancy: 1_260_000, otherOpex: 531_000, priorProfit: 1_750_000 },
  { name: "Calgary Kensington", market: "CA", subregion: "Western Canada", state: "Alberta", format: "Standard", status: "Trading", managerId: "mgr_tp", opened: "2019-04-13", area: 510, sales: 3_120_000, priorSales: 2_950_000, plan: 3_050_000, grossMarginRate: 0.522, labor: 568_000, occupancy: 393_000, otherOpex: 193_000, priorProfit: 512_000 },
  { name: "Toronto Queen West", market: "CA", subregion: "Central Canada", state: "Ontario", format: "Standard", status: "Trading", managerId: "mgr_tp", opened: "2020-02-08", area: 580, sales: 3_660_000, priorSales: 3_710_000, plan: 3_850_000, grossMarginRate: 0.518, labor: 717_000, occupancy: 673_000, otherOpex: 242_000, priorProfit: 386_000 },
  { name: "Mexico City Roma", market: "MX", subregion: "Central", state: "Mexico City", format: "Standard", status: "Trading", managerId: "mgr_ns", opened: "2024-11-16", area: 560, sales: 2_480_000, priorSales: 940_000, plan: 1_950_000, grossMarginRate: 0.503, labor: 531_000, occupancy: 575_000, otherOpex: 201_000, priorProfit: -310_000 },
  { name: "Monterrey Valle", market: "MX", subregion: "North", state: "Nuevo León", format: "Standard", status: "Trading", managerId: "mgr_ns", opened: "2026-03-14", area: 490, sales: 1_120_000, priorSales: 0, plan: 1_050_000, grossMarginRate: 0.497, labor: 213_000, occupancy: 190_000, otherOpex: 78_000, priorProfit: 0 },
  { name: "São Paulo Pinheiros", market: "BR", subregion: "Southeast", state: "São Paulo", format: "Standard", status: "Trading", managerId: "mgr_ns", opened: "2022-08-20", area: 600, sales: 2_860_000, priorSales: 2_540_000, plan: 2_650_000, grossMarginRate: 0.487, labor: 480_000, occupancy: 406_000, otherOpex: 212_000, priorProfit: 224_000 },
  { name: "London Seven Dials", market: "GB", subregion: "London", state: "Greater London", format: "Flagship", status: "Trading", managerId: "mgr_ew", opened: "2019-09-28", area: 1350, sales: 10_900_000, priorSales: 11_420_000, plan: 11_900_000, grossMarginRate: 0.552, labor: 2_049_000, occupancy: 3_728_000, otherOpex: 665_000, priorProfit: 1_060_000 },
  { name: "Manchester Ancoats", market: "GB", subregion: "North West", state: "Greater Manchester", format: "Standard", status: "Trading", managerId: "mgr_ew", opened: "2018-03-10", area: 610, sales: 3_940_000, priorSales: 3_660_000, plan: 3_800_000, grossMarginRate: 0.526, labor: 693_000, occupancy: 516_000, otherOpex: 232_000, priorProfit: 542_000 },
  { name: "Edinburgh Old Town", market: "GB", subregion: "Scotland", state: "City of Edinburgh", format: "Standard", status: "Trading", managerId: "mgr_ew", opened: "2016-07-16", area: 480, sales: 2_710_000, priorSales: 2_790_000, plan: 2_800_000, grossMarginRate: 0.519, labor: 537_000, occupancy: 580_000, otherOpex: 171_000, priorProfit: 141_000 },
  { name: "Swindon Outlet", market: "GB", subregion: "South West", state: "Wiltshire", format: "Outlet", status: "Trading", managerId: "mgr_ew", opened: "2020-10-24", area: 760, sales: 2_180_000, priorSales: 2_060_000, plan: 2_100_000, grossMarginRate: 0.371, labor: 329_000, occupancy: 270_000, otherOpex: 126_000, priorProfit: 45_000 },
  { name: "Munich Glockenbach", market: "DE", subregion: "South", state: "Bavaria", format: "Flagship", status: "Trading", managerId: "mgr_lg", opened: "2017-05-20", area: 1180, sales: 8_720_000, priorSales: 8_150_000, plan: 8_900_000, grossMarginRate: 0.546, labor: 1_509_000, occupancy: 1_142_000, otherOpex: 453_000, priorProfit: 1_434_000 },
  { name: "Hamburg Schanze", market: "DE", subregion: "North", state: "Hamburg", format: "Standard", status: "Refit", managerId: "mgr_lg", opened: "2016-04-02", area: 640, sales: 2_210_000, priorSales: 3_840_000, plan: 2_900_000, grossMarginRate: 0.497, labor: 548_000, occupancy: 499_000, otherOpex: 208_000, priorProfit: 476_000 },
  { name: "Paris Marais", market: "FR", subregion: "Île-de-France", state: "Paris", format: "Standard", status: "Trading", managerId: "mgr_nv", opened: "2019-11-09", area: 520, sales: 4_360_000, priorSales: 4_120_000, plan: 4_250_000, grossMarginRate: 0.538, labor: 876_000, occupancy: 828_000, otherOpex: 257_000, priorProfit: 441_000 },
  { name: "Lyon Presqu'île", market: "FR", subregion: "Auvergne-Rhône-Alpes", state: "Rhône", format: "Standard", status: "Trading", managerId: "mgr_nv", opened: "2021-05-29", area: 470, sales: 2_630_000, priorSales: 2_380_000, plan: 2_450_000, grossMarginRate: 0.524, labor: 494_000, occupancy: 371_000, otherOpex: 163_000, priorProfit: 274_000 },
  { name: "Chamonix Centre", market: "FR", subregion: "Auvergne-Rhône-Alpes", state: "Haute-Savoie", format: "Standard", status: "Trading", managerId: "mgr_nv", opened: "2015-12-12", area: 430, sales: 3_480_000, priorSales: 3_190_000, plan: 3_300_000, grossMarginRate: 0.561, labor: 612_000, occupancy: 390_000, otherOpex: 198_000, priorProfit: 651_000 },
  { name: "Madrid Malasaña", market: "ES", subregion: "Community of Madrid", state: "Madrid", format: "Standard", status: "Trading", managerId: "mgr_lo", opened: "2020-06-13", area: 500, sales: 2_940_000, priorSales: 2_710_000, plan: 2_800_000, grossMarginRate: 0.509, labor: 503_000, occupancy: 406_000, otherOpex: 191_000, priorProfit: 341_000 },
  { name: "Barcelona Gràcia", market: "ES", subregion: "Catalonia", state: "Barcelona", format: "Standard", status: "Pre-opening", managerId: "mgr_lo", opened: null, plannedOpening: "2026-11-14", area: 540, sales: 0, priorSales: 0, plan: null, grossMarginRate: 0.51, labor: 142_000, occupancy: 118_000, otherOpex: 54_000, priorProfit: 0 },
  { name: "Tokyo Shibuya", market: "JP", subregion: "Kanto", state: "Tokyo", format: "Flagship", status: "Trading", managerId: "mgr_dk", opened: "2018-10-06", area: 1220, sales: 11_400_000, priorSales: 10_360_000, plan: 10_800_000, grossMarginRate: 0.567, labor: 1_847_000, occupancy: 1_949_000, otherOpex: 559_000, priorProfit: 1_772_000 },
  { name: "Osaka Umeda", market: "JP", subregion: "Kansai", state: "Osaka", format: "Standard", status: "Trading", managerId: "mgr_dk", opened: "2020-09-19", area: 560, sales: 4_480_000, priorSales: 4_170_000, plan: 4_300_000, grossMarginRate: 0.541, labor: 757_000, occupancy: 712_000, otherOpex: 251_000, priorProfit: 621_000 },
  { name: "Gotemba Outlet", market: "JP", subregion: "Chubu", state: "Shizuoka", format: "Outlet", status: "Trading", managerId: "mgr_dk", opened: "2019-07-27", area: 690, sales: 3_020_000, priorSales: 2_870_000, plan: 2_950_000, grossMarginRate: 0.388, labor: 417_000, occupancy: 293_000, otherOpex: 157_000, priorProfit: 318_000 },
  { name: "Melbourne Fitzroy", market: "AU", subregion: "Southeast", state: "Victoria", format: "Standard", status: "Trading", managerId: "mgr_sc", opened: "2017-08-12", area: 590, sales: 3_840_000, priorSales: 3_580_000, plan: 3_750_000, grossMarginRate: 0.529, labor: 783_000, occupancy: 568_000, otherOpex: 230_000, priorProfit: 437_000 },
  { name: "Sydney Surry Hills", market: "AU", subregion: "Southeast", state: "New South Wales", format: "Standard", status: "Trading", managerId: "mgr_sc", opened: "2022-03-05", area: 520, sales: 2_360_000, priorSales: 2_610_000, plan: 2_650_000, grossMarginRate: 0.508, labor: 545_000, occupancy: 529_000, otherOpex: 168_000, priorProfit: 290_000 },
  { name: "Hobart Salamanca", market: "AU", subregion: "Southeast", state: "Tasmania", format: "Standard", status: "Trading", managerId: "mgr_sc", opened: "2024-04-13", area: 380, sales: 1_840_000, priorSales: 1_520_000, plan: 1_550_000, grossMarginRate: 0.536, labor: 353_000, occupancy: 217_000, otherOpex: 116_000, priorProfit: 214_000 },
]

export const STORES: Store[] = STORE_SEEDS.map((seed, index) => {
  const id = storeId(index)
  return { ...seed, id, searchText: searchTextOf({ ...seed, id }) }
})

// ── Create and edit ──

/** What the form edits; numbers stay text so an emptied input never snaps to 0. */
export interface StoreDraft {
  name: string
  market: CountryCode
  /** Empty until picked; each must sit in the level above it. */
  subregion: string
  state: string
  format: StoreFormat
  status: StoreStatus
  managerId: string
  area: string
  /** USD; empty is no plan. */
  plan: string
  /** ISO day: the opening, or the planned opening while Pre-opening. */
  openingDate: string
}

/** A new store's first planned opening: a Saturday one quarter out. */
export const NEW_STORE_OPENING = "2027-01-16"

export const NEW_STORE_DRAFT: StoreDraft = {
  name: "",
  market: "US",
  subregion: "",
  state: "",
  format: "Standard",
  status: "Pre-opening",
  managerId: "mgr_ms",
  area: "500",
  plan: "",
  openingDate: NEW_STORE_OPENING,
}

export const draftOf = (store: Store): StoreDraft => ({
  name: store.name,
  market: store.market,
  subregion: store.subregion,
  state: store.state,
  format: store.format,
  status: store.status,
  managerId: store.managerId,
  area: String(store.area),
  plan: store.plan === null ? "" : String(store.plan),
  openingDate: store.opened ?? store.plannedOpening ?? NEW_STORE_OPENING,
})

/** The edited fields applied to a record; closed results are never rewritten,
 *  the plan is. The date is the opening, or the planned one while Pre-opening. */
export function applyDraft(store: Store, draft: StoreDraft): Store {
  const preOpening = draft.status === "Pre-opening"
  const plan = draft.plan.trim()
  const next = {
    ...store,
    name: draft.name.trim(),
    market: draft.market,
    subregion: draft.subregion,
    state: draft.state,
    format: draft.format,
    status: draft.status,
    managerId: draft.managerId,
    area: Number(draft.area),
    plan: plan ? Number(plan) : null,
    opened: preOpening ? null : draft.openingDate,
    plannedOpening: preOpening ? draft.openingDate : undefined,
  }
  return { ...next, searchText: searchTextOf(next) }
}

/** A store added from the form has not traded, so every line starts at zero. */
export function storeFromDraft(draft: StoreDraft, index: number): Store {
  const blank: Store = {
    id: storeId(index),
    name: "",
    market: draft.market,
    subregion: draft.subregion,
    state: draft.state,
    format: draft.format,
    status: draft.status,
    managerId: draft.managerId,
    opened: null,
    area: 0,
    sales: 0,
    priorSales: 0,
    plan: null,
    grossMarginRate: FORMAT_GROSS_MARGIN[draft.format],
    labor: 0,
    occupancy: 0,
    otherOpex: 0,
    priorProfit: 0,
    searchText: "",
  }
  return applyDraft(blank, draft)
}