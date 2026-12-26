// One slice per browser, engine or version, every share and change derived
// from the line items in data.ts.
import {
  BROWSER_COLORS,
  BROWSERS,
  ENGINE_COLORS,
  ENGINES,
  LINES,
  RANGES,
  VERSION_MIX,
  VERSION_TONES,
  VISITS,
  type BrowserKey,
  type EngineKey,
  type LineKey,
  type RangeKey,
  type ViewState,
} from "./data"

export interface Slice {
  key: string
  /** The row's own label: a browser, an engine or a version. */
  label: string
  /** The row's label on a narrow card. */
  short: string
  /** The label read alone, as the center and the exports show it. */
  name: string
  color: string
  visitors: number
  /** 采购吨数；仅接真实品类数据时有值。 */
  tons?: number
  /** Visitors in the same span before; null for a version. */
  previous: number | null
  /** Of the slices in view. */
  share: number
  /** Of every visitor in the range, which the support line reads. */
  ofAll: number
  /** The share now less the share before, in points; null for a version. */
  change: number | null
  /** The browser this slice opens into, when it has versions. */
  drill: BrowserKey | null
}

export interface Breakdown {
  total: number
  /** 各品类吨数合计；仅接真实品类数据时有值。 */
  totalTons?: number
  /** The same slices' visitors before; null inside a browser. */
  totalBefore: number | null
  slices: Slice[]
}

type Scope = Pick<ViewState, "range" | "view" | "drill" | "includeOther">

interface Part {
  key: string
  label: string
  short: string
  name: string
  color: string
  visitors: number
  previous: number | null
  drill: BrowserKey | null
}

const BROWSER_KEYS: BrowserKey[] = [
  "chrome",
  "safari",
  "edge",
  "firefox",
  "samsung",
  "other",
]
const ENGINE_KEYS: EngineKey[] = ["blink", "webkit", "gecko", "other"]

export const rangeOf = (key: RangeKey) =>
  RANGES.find((range) => range.value === key) ?? RANGES[0]

export const lineOf = (key: LineKey) =>
  LINES.find((line) => line.value === key) ?? LINES[1]

const sumOf = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0)

/** Every visitor in the range, Other included, whatever the view hides. */
export const allVisitorsOf = (range: RangeKey) =>
  sumOf(BROWSER_KEYS.map((key) => VISITS[range][key][0]))

function browserParts(range: RangeKey, keys: BrowserKey[]): Part[] {
  return keys.map((key) => ({
    key,
    label: BROWSERS[key].label,
    short: BROWSERS[key].short ?? BROWSERS[key].label,
    name: BROWSERS[key].label,
    color: BROWSER_COLORS[key],
    visitors: VISITS[range][key][0],
    previous: VISITS[range][key][1],
    drill: BROWSERS[key].versions ? key : null,
  }))
}

function engineParts(range: RangeKey, keys: BrowserKey[]): Part[] {
  return ENGINE_KEYS.flatMap((engine) => {
    const members = keys.filter((key) => BROWSERS[key].engine === engine)
    if (members.length === 0) return []
    return {
      key: engine,
      label: ENGINES[engine].label,
      short: ENGINES[engine].label,
      name: ENGINES[engine].label,
      color: ENGINE_COLORS[engine],
      visitors: sumOf(members.map((key) => VISITS[range][key][0])),
      previous: sumOf(members.map((key) => VISITS[range][key][1])),
      drill: null,
    }
  })
}

/** A browser's visitors split by its version mix; the oldest version takes
 *  the rounding, so the versions always sum to the browser. */
function versionParts(range: RangeKey, browser: BrowserKey): Part[] {
  const versions = BROWSERS[browser].versions ?? []
  const mix = browser === "other" ? [] : VERSION_MIX[range][browser]
  const visitors = VISITS[range][browser][0]
  const counts = mix.map((part) => Math.round(visitors * part))
  counts[counts.length - 1] = visitors - sumOf(counts.slice(0, -1))
  const label = BROWSERS[browser].label
  return versions.map((version, index) => ({
    key: `${browser}-${index}`,
    label: version,
    short: version,
    name: version === "更早" ? `${label}（更早）` : `${label} ${version}`,
    color: `color-mix(in oklab, ${BROWSER_COLORS[browser]} ${VERSION_TONES[index]}%, var(--card))`,
    visitors: counts[index],
    previous: null,
    drill: null,
  }))
}

export function breakdownOf(scope: Scope): Breakdown {
  const keys = BROWSER_KEYS.filter(
    (key) => scope.includeOther || key !== "other"
  )
  const parts = scope.drill
    ? versionParts(scope.range, scope.drill)
    : scope.view === "engine"
      ? engineParts(scope.range, keys)
      : browserParts(scope.range, keys)
  const total = sumOf(parts.map((part) => part.visitors))
  const totalBefore = scope.drill
    ? null
    : sumOf(parts.map((part) => part.previous ?? 0))
  const all = allVisitorsOf(scope.range)
  return {
    total,
    totalBefore,
    slices: parts.map((part) => ({
      ...part,
      share: part.visitors / total,
      ofAll: part.visitors / all,
      change:
        part.previous === null || totalBefore === null
          ? null
          : part.visitors / total - part.previous / totalBefore,
    })),
  }
}

/** Every view a reader can open, built once, so a toggle hands the donut a
 *  dataset it already knows and its slices morph instead of redrawing. */
const cache = new Map<string, Breakdown>()

export function cachedBreakdown(scope: Scope) {
  const id = `${scope.range}:${scope.view}:${scope.drill}:${scope.includeOther}`
  const hit = cache.get(id)
  if (hit) return hit
  const built = breakdownOf(scope)
  cache.set(id, built)
  return built
}

/** The visitors in view against the same slices before, as a share. */
export const totalChangeOf = (breakdown: Breakdown) =>
  breakdown.totalBefore === null
    ? null
    : breakdown.total / breakdown.totalBefore - 1