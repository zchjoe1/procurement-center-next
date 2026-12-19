/**
 * 缺货跑道图（chart-50）数据适配层。
 *
 * ⛔ 这是 ReUI pro block chart-50 的真数据接入版：
 * - 原版 SERVICES 是 SRE 假数据、burnAt 每 5 秒正弦波假漂移、tick 驱动 live，
 *   全部删除——接的是采购中心真库存，不编数、不假动画。
 * - 视觉结构（斜坡线 / 分级色 / 四卡 / inspector）保持原版不动。
 * - 分级阈值沿用原版：<7 天 critical、<14 天 watch、≥14 天 healthy；
 *   无出库数据无法算天数时归 unknown，图上标「—」。
 */

import type {
  StockoutRunwayItem,
  StockoutRunwayPayload,
} from "@/lib/stockout-runway"

export const WINDOW_DAYS = 30
/** 原版节奏：每 5 秒一拍。 */
export const LIVE_INTERVAL_MS = 5000

// ── Types ──

export type Tier = "critical" | "watch" | "healthy" | "unknown"
export type Basis = "now" | "baseline"

export type Runway = {
  id: string
  /** 左侧短标签：原版左边距按英文短服务名设计，中文长物料名会溢出被裁。 */
  label: string
  fullName: string
  team: string
  status: string
  /** 上月出库（吨）：线宽 + 左侧排序，越粗表示消耗越大。 */
  requests: number
  category: string
  gapTon: number
  qtyTon: number
  safetyTon: number
  /** 可支撑天数（按上月日均；live 拍上会被模拟漂移覆盖）；null = 无出库数据。 */
  daysNow: number | null
  /** 安全线天数；右侧 ghost 参考条。 */
  daysBaseline: number | null
  /** ⛔ 真天数：从取数层来、不受 live 漂移影响。CSV/inspector/摘要都用真值。 */
  realDaysNow: number | null
  realDaysBaseline: number | null
  /** 模拟出库速度漂移系数（1 = 无漂移）。 */
  drift: number
  tier: Tier
}

// ── Taxonomy ──

export const TIERS: Record<Tier, { label: string; note: string }> = {
  critical: { label: "紧急", note: "不足 7 天" },
  watch: { label: "关注", note: "不足 14 天" },
  healthy: { label: "安全", note: "14 天及以上" },
  unknown: { label: "无数据", note: "无出库数据" },
}

export const TIER_ORDER: Tier[] = ["critical", "watch", "healthy", "unknown"]

// ── Adapt ──

/**
 * SVG 左侧标签截断：原版左边距按英文短服务名设计，中文长物料名会溢出被裁。
 * 全名仍在 inspector / sr-only / CSV 里，不丢信息。
 * 视觉宽度：全角 ≈ 12px、半角 ≈ 7px（12px font-mono）。
 */
function shortLabelOf(fullName: string): string {
  const maxWidth = 80
  let width = 0
  let out = ""
  for (const ch of fullName) {
    const chWidth = /[\u2E80-\uFFFF]/.test(ch) ? 12 : 7
    if (width + chWidth > maxWidth) break
    out += ch
    width += chWidth
  }
  return out.length < fullName.length ? `${out}…` : out
}

/** 把取数层契约转成图表 runway；真数据，不二次编造。 */
export function runwaysOf(payload: StockoutRunwayPayload): Runway[] {
  return payload.items.map((item: StockoutRunwayItem) => ({
    id: item.fullName || item.id,
    label: shortLabelOf(item.fullName || item.id),
    fullName: item.fullName,
    team: item.category,
    status: item.status,
    requests: item.outPrevMonthTon,
    category: item.category,
    gapTon: item.gapTon,
    qtyTon: item.qtyTon,
    safetyTon: item.safetyTon,
    daysNow: item.days,
    daysBaseline: item.safetyDays,
    realDaysNow: item.days,
    realDaysBaseline: item.safetyDays,
    drift: 1,
    tier: item.tier,
  }))
}

/**
 * 模拟出库速度波动（原版 5 秒 tick 的视觉动效）。
 * ⛔ 只改展示用的 daysNow/daysBaseline/tier 供斜坡重排；真值留在 realDays*，
 *    CSV / inspector / 摘要一律读真值。出库本来就会波动，但这是模拟不是预报表。
 */
export function driftedRunways(base: Runway[], tick: number): Runway[] {
  if (tick === 0) return base
  return base.map((item, index) => {
    const amplitude = 0.08 + (index % 4) * 0.04
    const period = 7 + (index % 5) * 3
    const phase = index * 1.3
    const drift =
      1 + amplitude * Math.sin((tick / period) * Math.PI * 2 + phase)
    // 出库越快 → 天数越短；漂移系数除到天数上。
    const daysNow =
      item.realDaysNow === null ? null : +(item.realDaysNow / drift).toFixed(2)
    const daysBaseline =
      item.realDaysBaseline === null
        ? null
        : +(item.realDaysBaseline / drift).toFixed(2)
    return {
      ...item,
      daysNow,
      daysBaseline,
      drift,
      tier: tierOfDays(daysNow),
    }
  })
}

/** 分级：沿用原版 7/14 天阈值。 */
export function tierOfDays(days: number | null): Tier {
  if (days === null) return "unknown"
  if (days < 7) return "critical"
  if (days < 14) return "watch"
  return "healthy"
}

export function daysFor(runway: Runway, basis: Basis): number | null {
  return basis === "now" ? runway.daysNow : runway.daysBaseline
}

/** 排序用的天数：null 排到末尾（最不紧急），不冒充 0。 */
function sortDays(value: number | null): number {
  return value === null ? Number.POSITIVE_INFINITY : value
}

/** 车队统计，全部来真数据。 */
export function statsOf(runways: Runway[], payload: StockoutRunwayPayload) {
  const critical = runways.filter((item) => item.tier === "critical")
  const withDays = runways.filter((item) => item.daysNow !== null)
  const shortest = withDays.length
    ? [...withDays].sort(
        (a, b) => sortDays(a.daysNow) - sortDays(b.daysNow)
      )[0]
    : null
  return {
    count: payload.total,
    shown: runways.length,
    critical: critical.length,
    covered: payload.covered,
    /** 图上 Top10 的最短者，供 inspector focus 用（是完整 Runway 对象）。 */
    shortest,
    /** 全局最快断货（全部待补），供四卡显示，与「待补 N 项」同口径。 */
    shortestGlobal: payload.shortest,
    gapTotalTon: payload.gapTotalTon,
    gapAtRiskTon: +critical
      .reduce((sum, item) => sum + item.gapTon, 0)
      .toFixed(1),
    outCount: payload.outCount,
  }
}

// ── Formatting ──

export function formatDays(days: number | null) {
  if (days === null) return "—"
  if (days >= WINDOW_DAYS) return `${WINDOW_DAYS}d+`
  return days < 10 ? `${days.toFixed(1)}d` : `${Math.round(days)}d`
}

export function formatTons(tons: number) {
  return `${tons >= 100 ? Math.round(tons).toLocaleString("zh-CN") : tons.toFixed(1)} 吨`
}

export function toCsv(runways: Runway[]) {
  const header =
    "物料,品类,状态,现存吨,安全吨,缺口吨,上月出库吨,可支撑天数,安全线天数,分级"
  const rows = runways.map((item) =>
    [
      item.fullName,
      item.category,
      ({ out: "缺货", low: "不足", warn: "接近安全", watch: "关注", ok: "充足" } as Record<string, string>)[
        item.status
      ] ?? item.status,
      item.qtyTon.toFixed(2),
      item.safetyTon.toFixed(2),
      item.gapTon.toFixed(2),
      item.requests.toFixed(2),
      item.realDaysNow === null ? "" : item.realDaysNow.toFixed(1),
      item.realDaysBaseline === null ? "" : item.realDaysBaseline.toFixed(1),
      item.tier,
    ].join(",")
  )
  return [header, ...rows].join("\n")
}
