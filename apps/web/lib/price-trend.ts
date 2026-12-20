import { prisma } from "@/lib/db"
import { rootClassName } from "@/lib/material-classes"
import { latestCompleteMonth } from "@/lib/star-map"

/**
 * 采购分析 · 价格趋势（服务端取数 + 纯函数聚合）。
 *
 * 数据源 `purchase_invoice`（发票明细），只取 **吨计价** 行：其它单位（张/只/个…）
 * 的「单价」不可比，混进来会把加权均价拉成噪音。
 *
 * 口径（页面脚注同此）：
 * - 发票基础过滤：`src != 'nc' OR nc_status IN ('2','3')`；吨计价、数量 > 0、金额 > 0；
 * - 材料品类：NC 物料编码前 2 位 → 根分类（`rootClassName`），同一材料跨编码时
 *   按窗口内金额占优的编码定性（不取 MAX(code)，防漂移）；
 * - 指数基期 = 上一完整自然年（锚定年 - 1）的年加权均价 = 100；每个材料用自身
 *   基期均价折算月/季指数，再按当期采购额加权汇总（Laspeyres 式的当期权）；
 * - 锚定「最近一个完整月」，当月半个月数据不纳入（同供应关系页）；
 * - 样本 = 基期有采购价、且窗口内至少 2 个月有成交价的材料；
 * - 品类筛选只作用于综合指数 / 盯盘 / 下钻；「品类价格指数」卡恒展示全部品类，
 *   作为横向对照；
 * - 盯盘表与下钻恒用 **月度现价**（不受 月度/季度 粒度影响，只受 含税/不含税 与
 *   品类筛选影响）：当前价 = 近 12 个完整月里最新有成交月的加权均价，环比 =
 *   对比上一个有成交月，同比 = 对比去年同月；历史分位 = 当前价在近 60 个月月度
 *   加权均价中的分位（≥ 样本月数 6 个才给），≥ 80% 视为高位；
 * - 近 12 月采购额 / 量 = 最近 12 个完整月的样本合计，「较去年」= 对比此前 12 个月。
 */

const BASE_FILTER = "(COALESCE(src,'') != 'nc' OR COALESCE(nc_status,'') IN ('2','3'))"
const TON_FILTER =
  "TRIM(COALESCE(unit,'')) = '吨' AND COALESCE(material_name,'') <> '' AND CAST(COALESCE(NULLIF(qty,''),'0') AS REAL) > 0"

/** 历史分位回溯月数（近 5 年）。 */
const HISTORY_MONTHS = 60
/** 「近期」「近 12 月」的窗口月数。 */
const RECENT_MONTHS = 12
/** 默认盯盘清单 = 近期采购额 Top N 主材。 */
export const WATCH_DEFAULT_TOP = 8
/** 盯盘清单存 app_setting（值是 JSON 字符串数组；缺省 = 用默认 Top N）。 */
export const PRICE_WATCH_KEY = "price_trend_watchlist"
/** 指数卡与盯盘表展示的品类行数上限（设计稿 5 行）。 */
const CATEGORY_TOP = 5
/** 单个材料历史分位至少需要的月度价格点数。 */
const MIN_HISTORY_POINTS = 6

const RAW_TTL_MS = 5 * 60 * 1000

export type PriceTrendGran = "month" | "quarter"
export type PriceTrendBasis = "tax" | "net"

export type PriceRawRow = {
  ym: string
  mat: string
  p2: string
  qty: number
  /** local_total_amount_cents（含税，分） */
  total: number
  /** local_net_amount_cents（不含税，分） */
  net: number
}

export type PriceIndexPoint = {
  label: string
  cur: number | null
  prev: number | null
}

export type PriceCategoryRow = {
  name: string
  value: number
  delta: number | null
  /** Progress 视觉占比 0–100（以 0 为起点的绝对刻度，按全组最大指数缩放）。 */
  bar: number
  /** 基期 100 在同一 0–100 刻度上的位置，用于在轨道上画基准刻度。 */
  base: number
}

export type PriceWatchRow = {
  name: string
  category: string
  /** 元/吨 */
  price: number
  mom: number | null
  yoy: number | null
  pct: number | null
}

export type PriceCandidate = {
  name: string
  category: string
  amount12Wan: number
}

export type PriceDrillPoint = {
  label: string
  price: number | null
  qty: number | null
}

export type PriceDrill = {
  name: string
  category: string
  pct: number | null
  currentPrice: number
  mom: number | null
  yoy: number | null
  qty12: number
  qtyYoy: number | null
  amount12Wan: number
  amountYoy: number | null
  range: [number, number] | null
  points: PriceDrillPoint[]
}

export type PriceTrendData = {
  gran: PriceTrendGran
  basis: PriceTrendBasis
  /** 生效的品类筛选（"" = 全部品类） */
  cat: string
  /** 数据锚定的最近完整月 YYYY-MM */
  anchorYm: string
  year: string
  prevYear: string
  /** 指数样本材料数（受品类筛选影响） */
  sampleCount: number
  categoriesAll: string[]
  indexSeries: PriceIndexPoint[]
  composite: {
    last: number | null
    mom: number | null
    yoy: number | null
    prevYearIndex: number | null
    yoyDeltaPp: number | null
    yoyTrendText: string
    indexSpark: number[]
    yoySpark: number[]
  }
  categoryRows: PriceCategoryRow[]
  categoryCount: number
  strongest: { name: string; delta: number } | null
  weakest: { name: string; delta: number } | null
  watch: {
    rows: PriceWatchRow[]
    /** 是否使用自定义清单（false = 默认近期采购额 Top N） */
    custom: boolean
    candidates: PriceCandidate[]
  }
  /** 盯盘材料的下钻数据，顺序与 watch.rows 一致 */
  drills: PriceDrill[]
  spend: {
    amount12Wan: number
    yoy: number | null
    spark: number[]
  }
  /** 近 12 个月每月有成交的样本材料数 */
  sampleSpark: number[]
}

export type PriceBuildOptions = {
  anchorYm: string
  gran?: string
  basis?: string
  cat?: string
  /** 自定义盯盘材料名清单；null/undefined = 默认 Top N */
  watchlist?: string[] | null
}

function pad2(n: number) {
  return String(n).padStart(2, "0")
}

export function shiftMonth(ym: string, delta: number): string {
  const y = Number(ym.slice(0, 4))
  const m = Number(ym.slice(5, 7))
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7)
}

function monthsBetween(fromYm: string, toYm: string): string[] {
  const out: string[] = []
  let cur = fromYm
  // 上限保护：窗口最长 60 个月，正常循环远小于 120 次
  for (let i = 0; i < 120 && cur <= toYm; i++) {
    out.push(cur)
    cur = shiftMonth(cur, 1)
  }
  return out
}

const round1 = (v: number) => Math.round(v * 10) / 10
const round2 = (v: number) => Math.round(v * 100) / 100

type Cell = { qty: number; amt: number }
type MatAgg = {
  name: string
  cat: string
  months: Map<string, Cell>
}
type PeriodCell = { price: number; amt: number }

function priceOfCell(c: Cell | undefined): number | null {
  if (!c || !(c.qty > 0) || !(c.amt > 0)) return null
  return c.amt / c.qty / 100
}

/**
 * 纯函数：把原始分组行聚合成价格趋势页的全部读数。
 *
 * 不碰数据库、不读系统时钟（锚定月由调用方传入），便于用夹具单测口径。
 * 数据不足（没有样本材料）返回 null，由页面展示「暂不可用」。
 */
export function buildPriceTrend(
  rows: PriceRawRow[],
  opts: PriceBuildOptions
): PriceTrendData | null {
  const anchorYm = (opts.anchorYm || "").trim()
  if (!/^\d{4}-\d{2}$/.test(anchorYm)) return null
  const gran: PriceTrendGran = opts.gran === "quarter" ? "quarter" : "month"
  const basis: PriceTrendBasis = opts.basis === "net" ? "net" : "tax"
  const year = anchorYm.slice(0, 4)
  const prevYear = String(Number(year) - 1)
  const anchorMonth = Number(anchorYm.slice(5, 7))
  const fromYm = shiftMonth(anchorYm, -(HISTORY_MONTHS - 1))

  /* ---------- 1) 材料 × 月 聚合 ---------- */
  const catP2 = new Map<string, Map<string, number>>()
  const matMonths = new Map<string, Map<string, Cell>>()
  for (const r of rows) {
    const ym = (r.ym || "").trim()
    const mat = (r.mat || "").trim()
    if (!ym || !mat || ym < fromYm || ym > anchorYm) continue
    const qty = Number(r.qty)
    if (!(qty > 0)) continue
    const cent = basis === "tax" ? Number(r.total) : Number(r.net)
    if (!(cent > 0)) continue
    const p2 = (r.p2 || "").trim()

    let p2m = catP2.get(mat)
    if (!p2m) catP2.set(mat, (p2m = new Map()))
    p2m.set(p2, (p2m.get(p2) ?? 0) + cent)

    let mm = matMonths.get(mat)
    if (!mm) matMonths.set(mat, (mm = new Map()))
    const cell = mm.get(ym)
    if (cell) {
      cell.qty += qty
      cell.amt += cent
    } else {
      mm.set(ym, { qty, amt: cent })
    }
  }

  /* ---------- 2) 品类定性 + 指数样本筛选 ---------- */
  const mats = new Map<string, MatAgg>()
  const basePrice = new Map<string, number>()
  const sampleAll: MatAgg[] = []
  for (const [name, months] of matMonths) {
    const p2m = catP2.get(name)
    let bestP2 = ""
    let bestV = -Infinity
    if (p2m) {
      for (const p2 of [...p2m.keys()].sort()) {
        const v = p2m.get(p2) ?? 0
        if (v > bestV) {
          bestV = v
          bestP2 = p2
        }
      }
    }
    const agg: MatAgg = { name, cat: rootClassName(bestP2), months }
    mats.set(name, agg)

    // 基期均价 = 基期完整自然年的 金额合计 / 数量合计（元/吨）
    let qty = 0
    let amt = 0
    for (const [ym, c] of months) {
      if (ym.startsWith(`${prevYear}-`)) {
        qty += c.qty
        amt += c.amt
      }
    }
    if (!(qty > 0) || !(amt > 0)) continue
    if (months.size < 2) continue
    const bp = amt / qty / 100
    if (!(bp > 0)) continue
    basePrice.set(name, bp)
    sampleAll.push(agg)
  }
  if (sampleAll.length === 0) return null

  /* ---------- 3) 品类选项与筛选 ---------- */
  const recentWindow = monthsBetween(
    shiftMonth(anchorYm, -(RECENT_MONTHS - 1)),
    anchorYm
  )
  const prevRecentWindow = monthsBetween(
    shiftMonth(anchorYm, -(RECENT_MONTHS * 2 - 1)),
    shiftMonth(anchorYm, -RECENT_MONTHS)
  )

  const recentAmtOf = (m: MatAgg) => {
    let amt = 0
    for (const ym of recentWindow) {
      const c = m.months.get(ym)
      if (c) amt += c.amt
    }
    return amt
  }
  const catSpend = new Map<string, number>()
  for (const m of sampleAll) {
    catSpend.set(m.cat, (catSpend.get(m.cat) ?? 0) + recentAmtOf(m))
  }
  const categoriesAll = [...catSpend.keys()].sort((a, b) => {
    const d = (catSpend.get(b) ?? 0) - (catSpend.get(a) ?? 0)
    return d !== 0 ? d : a.localeCompare(b, "zh-CN")
  })
  const catQuery = (opts.cat || "").trim()
  const cat = categoriesAll.includes(catQuery) ? catQuery : ""
  const sample = cat ? sampleAll.filter((m) => m.cat === cat) : sampleAll
  const sampleNames = sample.map((m) => m.name)
  const sampleNameSet = new Set(sampleNames)

  /* ---------- 4) 期间桶（月 / 完整季）与加权指数 ---------- */
  const lastQ = Math.floor(anchorMonth / 3)
  const lastQuarterKey = lastQ > 0 ? `${year}Q${lastQ}` : `${prevYear}Q4`

  const periodOfYm = (ym: string) =>
    gran === "month"
      ? ym
      : `${ym.slice(0, 4)}Q${Math.ceil(Number(ym.slice(5, 7)) / 3)}`

  const periodsOfYear = (y: string) =>
    gran === "month"
      ? Array.from({ length: 12 }, (_, i) => `${y}-${pad2(i + 1)}`)
      : [1, 2, 3, 4].map((q) => `${y}Q${q}`)

  const labelOfPeriod = (p: string) =>
    gran === "month" ? `${Number(p.slice(5, 7))}月` : p.slice(4)

  const periodCells = new Map<string, Map<string, PeriodCell>>()
  for (const m of sampleAll) {
    const sums = new Map<string, Cell>()
    for (const [ym, c] of m.months) {
      const p = periodOfYm(ym)
      if (gran === "quarter" && p > lastQuarterKey) continue
      const sum = sums.get(p)
      if (sum) {
        sum.qty += c.qty
        sum.amt += c.amt
      } else {
        sums.set(p, { qty: c.qty, amt: c.amt })
      }
    }
    const out = new Map<string, PeriodCell>()
    for (const [p, s] of sums) {
      const price = priceOfCell(s)
      if (price != null) out.set(p, { price, amt: s.amt })
    }
    periodCells.set(m.name, out)
  }

  const weightedIndex = (names: string[], period: string): number | null => {
    let sw = 0
    let sv = 0
    for (const name of names) {
      const cell = periodCells.get(name)?.get(period)
      if (!cell) continue
      const bp = basePrice.get(name)
      if (!bp) continue
      const idx = (cell.price / bp) * 100
      sw += cell.amt
      sv += idx * cell.amt
    }
    return sw > 0 ? sv / sw : null
  }

  const curPeriods = periodsOfYear(year)
  const prevPeriods = periodsOfYear(prevYear)
  const curRaw = curPeriods.map((p) => weightedIndex(sampleNames, p))
  const prevRaw = prevPeriods.map((p) => weightedIndex(sampleNames, p))

  let lastIdx = -1
  for (let i = curRaw.length - 1; i >= 0; i--) {
    if (curRaw[i] != null) {
      lastIdx = i
      break
    }
  }

  const indexSeries: PriceIndexPoint[] = curPeriods.map((p, i) => ({
    label: labelOfPeriod(p),
    cur: curRaw[i] != null ? round1(curRaw[i]!) : null,
    prev: prevRaw[i] != null ? round1(prevRaw[i]!) : null,
  }))

  let lastRaw: number | null = null
  let mom: number | null = null
  let yoy: number | null = null
  let prevYearIndex: number | null = null
  if (lastIdx >= 0) {
    lastRaw = curRaw[lastIdx]
    const prevSame = prevRaw[lastIdx]
    prevYearIndex = prevSame
    const prevPeriodRaw =
      lastIdx > 0
        ? curRaw[lastIdx - 1]
        : weightedIndex(sampleNames, prevPeriods[prevPeriods.length - 1])
    if (lastRaw != null && prevPeriodRaw) {
      mom = ((lastRaw - prevPeriodRaw) / prevPeriodRaw) * 100
    }
    if (lastRaw != null && prevSame) {
      yoy = ((lastRaw - prevSame) / prevSame) * 100
    }
  }

  // 同比涨幅序列（当年各期 vs 去年同期的指数涨跌）
  const yoyRaw: (number | null)[] = curRaw.map((cur, i) => {
    const prev = prevRaw[i]
    return cur != null && prev ? ((cur - prev) / prev) * 100 : null
  })
  const unitWord = gran === "month" ? "月" : "季"
  let yoyDeltaPp: number | null = null
  if (lastIdx > 0 && yoyRaw[lastIdx] != null && yoyRaw[lastIdx - 1] != null) {
    yoyDeltaPp = yoyRaw[lastIdx]! - yoyRaw[lastIdx - 1]!
  }
  const yoyTrendText = (() => {
    if (lastIdx < 1) return "—"
    const cur = yoyRaw[lastIdx]
    const prev = yoyRaw[lastIdx - 1]
    if (cur == null || prev == null) return "—"
    const diff = cur - prev
    if (Math.abs(diff) < 0.05) return `与上${unitWord}持平`
    const up = diff > 0
    let n = 0
    for (let i = lastIdx; i >= 1; i--) {
      const a = yoyRaw[i]
      const b = yoyRaw[i - 1]
      if (a == null || b == null) break
      const d = a - b
      if (up ? d > 0.05 : d < -0.05) n += 1
      else break
    }
    const word = up ? "扩大" : "收窄"
    return n >= 2 ? `连续 ${n} ${unitWord}${word}` : `较上${unitWord}${word}`
  })()

  /* ---------- 5) 品类价格指数（全部品类，横向对照） ---------- */
  const catResults: { name: string; value: number; delta: number | null }[] = []
  for (const name of categoriesAll) {
    const names = sampleAll.filter((m) => m.cat === name).map((m) => m.name)
    const cur = curPeriods.map((p) => weightedIndex(names, p))
    let idx = -1
    for (let i = cur.length - 1; i >= 0; i--) {
      if (cur[i] != null) {
        idx = i
        break
      }
    }
    if (idx < 0) continue
    const value = cur[idx]!
    // 环比：优先上一期；某品类上一期没成交（稀疏）时回退到上一个有值的期
    let prevIdx = -1
    for (let i = idx - 1; i >= 0; i--) {
      if (cur[i] != null) {
        prevIdx = i
        break
      }
    }
    const prevPeriodV =
      prevIdx >= 0
        ? cur[prevIdx]
        : weightedIndex(names, prevPeriods[prevPeriods.length - 1])
    const delta = prevPeriodV
      ? ((value - prevPeriodV) / prevPeriodV) * 100
      : null
    catResults.push({ name, value, delta })
  }
  catResults.sort((a, b) => b.value - a.value)
  const shownCats = catResults.slice(0, CATEGORY_TOP)
  // 绝对刻度：以 0 为起点、按全组最大指数留 5% 余量后向上取整到 10，
  // 至少 120 保证基期 100 不贴右边；同时给出 100 的刻度位置（base），
  // 这样 100.0 的品类不会被画成「垫底」。
  const maxVal = shownCats.length
    ? Math.max(...shownCats.map((c) => c.value))
    : 100
  const barMax = Math.max(
    120,
    Math.ceil((Math.max(100, maxVal) * 1.05) / 10) * 10
  )
  const base = Math.round((100 / barMax) * 100)
  const categoryRows: PriceCategoryRow[] = shownCats.map((c) => ({
    name: c.name,
    value: round1(c.value),
    delta: c.delta != null ? round1(c.delta) : null,
    bar: Math.round(Math.max(0, Math.min(100, (c.value / barMax) * 100))),
    base,
  }))
  // 页脚的最强/最弱只从展示出来的这几行里挑，避免点名一行没画出来的品类
  const withDelta = shownCats.filter(
    (c): c is { name: string; value: number; delta: number } => c.delta != null
  )
  const strongest = withDelta.length
    ? withDelta.reduce((a, b) => (b.delta > a.delta ? b : a))
    : null
  const weakest = withDelta.length
    ? withDelta.reduce((a, b) => (b.delta < a.delta ? b : a))
    : null

  /* ---------- 6) 盯盘材料（恒月度现价） ---------- */
  const priceAt = (m: MatAgg, ym: string) => priceOfCell(m.months.get(ym))

  const sampleWithRecent = sample.map((m) => {
    let recentAmt = 0
    let prevAmt = 0
    for (const ym of recentWindow) recentAmt += m.months.get(ym)?.amt ?? 0
    for (const ym of prevRecentWindow) prevAmt += m.months.get(ym)?.amt ?? 0
    return { m, recentAmt, prevAmt }
  })
  const sortedByRecent = [...sampleWithRecent].sort((a, b) => {
    const d = b.recentAmt - a.recentAmt
    return d !== 0 ? d : a.m.name.localeCompare(b.m.name, "zh-CN")
  })
  const defaultNames = sortedByRecent
    .filter((x) => x.recentAmt > 0)
    .slice(0, WATCH_DEFAULT_TOP)
    .map((x) => x.m.name)
  const custom = Array.isArray(opts.watchlist)
  const watchNames = custom
    ? uniq((opts.watchlist ?? []).map((s) => s.trim()).filter(Boolean)).filter((n) =>
        sampleNameSet.has(n)
      )
    : defaultNames

  const buildWatchRow = (name: string): PriceWatchRow | null => {
    const m = mats.get(name)
    if (!m) return null
    // 当前价：近 12 个完整月里最新有成交的月份
    let latestYm = ""
    for (const ym of recentWindow) if (priceAt(m, ym) != null) latestYm = ym
    if (!latestYm) return null
    const price = priceAt(m, latestYm)!
    // 环比：上一个有成交月（不限 12 月窗口，取同期历史里最近的一月）
    const allPriceMonths = [...m.months.keys()]
      .filter((ym) => priceAt(m, ym) != null)
      .sort()
    const at = allPriceMonths.indexOf(latestYm)
    const prevYm = at > 0 ? allPriceMonths[at - 1] : ""
    const prevPrice = prevYm ? priceAt(m, prevYm) : null
    const momPct = prevPrice ? ((price - prevPrice) / prevPrice) * 100 : null
    // 同比：去年同月
    const yoyPrice = priceAt(m, shiftMonth(latestYm, -12))
    const yoyPct = yoyPrice ? ((price - yoyPrice) / yoyPrice) * 100 : null
    // 历史分位：近 60 个月月度均价位置
    const hist = allPriceMonths
      .filter((ym) => ym >= fromYm && ym <= anchorYm)
      .map((ym) => priceAt(m, ym)!)
    const pct =
      hist.length >= MIN_HISTORY_POINTS
        ? Math.round((hist.filter((v) => v <= price + 1e-9).length / hist.length) * 100)
        : null
    return {
      name,
      category: m.cat,
      price,
      mom: momPct != null ? round1(momPct) : null,
      yoy: yoyPct != null ? round1(yoyPct) : null,
      pct,
    }
  }
  const watchRows = watchNames
    .map(buildWatchRow)
    .filter((r): r is PriceWatchRow => r != null)

  const candidates: PriceCandidate[] = sortedByRecent.map((x) => ({
    name: x.m.name,
    category: x.m.cat,
    amount12Wan: Math.round(x.recentAmt / 1_000_000),
  }))

  /* ---------- 7) 下钻：每种盯盘材料的近 12 月走势与指标 ---------- */
  const buildDrill = (wanted: PriceWatchRow): PriceDrill => {
    const m = mats.get(wanted.name)!
    const points: PriceDrillPoint[] = recentWindow.map((ym) => {
      const c = m.months.get(ym)
      const p = priceOfCell(c)
      return {
        label: `${Number(ym.slice(5, 7))}月`,
        price: p != null ? round1(p) : null,
        qty: c ? Math.round(c.qty * 10) / 10 : null,
      }
    })
    let qty12 = 0
    let qtyPrev = 0
    let amt12 = 0
    let amtPrev = 0
    for (const ym of recentWindow) {
      const c = m.months.get(ym)
      if (!c) continue
      qty12 += c.qty
      amt12 += c.amt
    }
    for (const ym of prevRecentWindow) {
      const c = m.months.get(ym)
      if (!c) continue
      qtyPrev += c.qty
      amtPrev += c.amt
    }
    const prices = points.map((p) => p.price).filter((v): v is number => v != null)
    return {
      name: wanted.name,
      category: wanted.category,
      pct: wanted.pct,
      currentPrice: wanted.price,
      mom: wanted.mom,
      yoy: wanted.yoy,
      qty12: Math.round(qty12 * 10) / 10,
      qtyYoy: qtyPrev > 0 ? round1(((qty12 - qtyPrev) / qtyPrev) * 100) : null,
      amount12Wan: Math.round(amt12 / 1_000_000),
      amountYoy: amtPrev > 0 ? round1(((amt12 - amtPrev) / amtPrev) * 100) : null,
      range: prices.length
        ? [round1(Math.min(...prices)), round1(Math.max(...prices))]
        : null,
      points,
    }
  }
  const drills = watchRows.map(buildDrill)

  /* ---------- 8) 近 12 月采购额与样本走势 ---------- */
  let spend12 = 0
  let spendPrev = 0
  for (const x of sampleWithRecent) {
    spend12 += x.recentAmt
    spendPrev += x.prevAmt
  }
  const spendSpark = recentWindow.map((ym) => {
    let cents = 0
    for (const name of sampleNames) {
      cents += mats.get(name)?.months.get(ym)?.amt ?? 0
    }
    return Math.round(cents / 1_000_000)
  })
  const sampleSpark = recentWindow.map((ym) => {
    let n = 0
    for (const name of sampleNames) {
      if (priceAt(mats.get(name)!, ym) != null) n += 1
    }
    return n
  })

  return {
    gran,
    basis,
    cat,
    anchorYm,
    year,
    prevYear,
    sampleCount: sample.length,
    categoriesAll,
    indexSeries,
    composite: {
      last: lastRaw != null ? round1(lastRaw) : null,
      mom: mom != null ? round1(mom) : null,
      yoy: yoy != null ? round1(yoy) : null,
      prevYearIndex: prevYearIndex != null ? round1(prevYearIndex) : null,
      yoyDeltaPp: yoyDeltaPp != null ? round1(yoyDeltaPp) : null,
      yoyTrendText,
      indexSpark: curRaw
        .filter((v): v is number => v != null)
        .map((v) => round2(v)),
      yoySpark: yoyRaw
        .slice(0, lastIdx >= 0 ? lastIdx + 1 : 0)
        .filter((v): v is number => v != null)
        .map((v) => round2(v)),
    },
    categoryRows,
    categoryCount: catResults.length,
    strongest: strongest
      ? { name: strongest.name, delta: round1(strongest.delta) }
      : null,
    weakest: weakest ? { name: weakest.name, delta: round1(weakest.delta) } : null,
    watch: {
      rows: watchRows,
      custom,
      candidates,
    },
    drills,
    spend: {
      amount12Wan: Math.round(spend12 / 1_000_000),
      yoy:
        spendPrev > 0 ? round1(((spend12 - spendPrev) / spendPrev) * 100) : null,
      spark: spendSpark,
    },
    sampleSpark,
  }
}

function uniq(list: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const s of list) {
    if (seen.has(s)) continue
    seen.add(s)
    out.push(s)
  }
  return out
}

/* ------------------------------------------------------------------ */
/* 数据库取数                                                          */
/* ------------------------------------------------------------------ */

let rawCache: {
  at: number
  anchorYm: string
  rows: PriceRawRow[]
} | null = null

export function invalidatePriceTrend() {
  rawCache = null
}

async function loadPriceRaw(): Promise<{ anchorYm: string; rows: PriceRawRow[] }> {
  if (rawCache && Date.now() - rawCache.at < RAW_TTL_MS) {
    return { anchorYm: rawCache.anchorYm, rows: rawCache.rows }
  }
  const maxRows = await prisma.$queryRawUnsafe<{ ym: string | null }[]>(
    `SELECT MAX(ym) AS ym FROM purchase_invoice
      WHERE ${BASE_FILTER} AND ${TON_FILTER} AND COALESCE(ym,'') <> ''`
  )
  const maxYm = maxRows[0]?.ym ?? ""
  const anchorYm = latestCompleteMonth(maxYm)
  if (!anchorYm) return { anchorYm: "", rows: [] }

  const fromYm = shiftMonth(anchorYm, -(HISTORY_MONTHS - 1))
  const rows = await prisma.$queryRawUnsafe<
    {
      ym: string
      mat: string
      p2: string
      qty: number | bigint | string
      total: number | bigint | null
      net: number | bigint | null
    }[]
  >(
    `SELECT ym,
            material_name AS mat,
            substr(TRIM(COALESCE(material_code,'')),1,2) AS p2,
            SUM(CAST(qty AS REAL)) AS qty,
            SUM(local_total_amount_cents) AS total,
            SUM(local_net_amount_cents) AS net
       FROM purchase_invoice
      WHERE ${BASE_FILTER} AND ${TON_FILTER}
        AND ym >= ? AND ym <= ?
      GROUP BY ym, mat, p2`,
    fromYm,
    anchorYm
  )
  const parsed: PriceRawRow[] = rows.map((r) => ({
    ym: r.ym,
    mat: r.mat,
    p2: r.p2,
    qty: Number(r.qty ?? 0),
    total: Number(r.total ?? 0),
    net: Number(r.net ?? 0),
  }))
  rawCache = { at: Date.now(), anchorYm, rows: parsed }
  return { anchorYm, rows: parsed }
}

export async function getSavedWatchlist(): Promise<string[] | null> {
  const row = await prisma.appSetting.findUnique({ where: { key: PRICE_WATCH_KEY } })
  if (!row) return null
  try {
    const v: unknown = JSON.parse(row.value)
    if (!Array.isArray(v)) return null
    return uniq(v.filter((x): x is string => typeof x === "string").map((s) => s.trim()).filter(Boolean))
  } catch {
    return null
  }
}

export async function saveWatchlist(names: string[]): Promise<void> {
  const value = JSON.stringify(uniq(names))
  await prisma.appSetting.upsert({
    where: { key: PRICE_WATCH_KEY },
    create: { key: PRICE_WATCH_KEY, value },
    update: { value },
  })
}

export type PriceTrendParams = {
  gran?: string
  basis?: string
  cat?: string
}

export async function getPriceTrend(
  params: PriceTrendParams = {}
): Promise<PriceTrendData | null> {
  const raw = await loadPriceRaw()
  if (!raw.anchorYm || raw.rows.length === 0) return null
  const saved = await getSavedWatchlist()
  return buildPriceTrend(raw.rows, {
    anchorYm: raw.anchorYm,
    gran: params.gran,
    basis: params.basis,
    cat: params.cat,
    watchlist: saved,
  })
}

/**
 * 任意样本材料的单材料下钻（查询用，不依赖也不改动盯盘清单）。
 * 复用整页聚合：把该材料当作唯一「盯盘」材料算一份 PriceDrill，读数与盯盘表同名材料完全一致。
 * 材料不在指数样本内 / 近 12 月无成交 → null。
 */
export async function getPriceDrill(
  name: string,
  params: { basis?: string } = {}
): Promise<PriceDrill | null> {
  const target = name.trim()
  if (!target) return null
  const raw = await loadPriceRaw()
  if (!raw.anchorYm || raw.rows.length === 0) return null
  const data = buildPriceTrend(raw.rows, {
    anchorYm: raw.anchorYm,
    basis: params.basis,
    watchlist: [target],
  })
  return data?.drills[0] ?? null
}

/* ------------------------------------------------------------------ */
/* 盯盘清单写操作（API 路由用；仅管理员）                                */
/* ------------------------------------------------------------------ */

export type WatchMutationResult =
  | { ok: true; names: string[] }
  | { ok: false; error: string; status: number }

export async function addWatchMaterial(name: string): Promise<WatchMutationResult> {
  const target = name.trim()
  if (!target) return { ok: false, error: "缺少材料名", status: 400 }
  const data = await getPriceTrend({})
  if (!data) return { ok: false, error: "价格趋势数据暂不可用", status: 503 }
  if (!data.watch.candidates.some((c) => c.name === target)) {
    return { ok: false, error: "材料不在指数样本内（仅吨计价材料可盯盘）", status: 400 }
  }
  const saved = await getSavedWatchlist()
  const base = saved ?? data.watch.rows.map((r) => r.name)
  if (base.includes(target)) return { ok: true, names: base }
  const next = [...base, target]
  await saveWatchlist(next)
  invalidatePriceTrend()
  return { ok: true, names: next }
}

export async function removeWatchMaterial(name: string): Promise<WatchMutationResult> {
  const target = name.trim()
  if (!target) return { ok: false, error: "缺少材料名", status: 400 }
  const data = await getPriceTrend({})
  if (!data) return { ok: false, error: "价格趋势数据暂不可用", status: 503 }
  const saved = await getSavedWatchlist()
  const base = saved ?? data.watch.rows.map((r) => r.name)
  const next = base.filter((n) => n !== target)
  await saveWatchlist(next)
  invalidatePriceTrend()
  return { ok: true, names: next }
}

/** 清除自定义盯盘清单，恢复默认「近期采购额 Top 8」。 */
export async function resetWatchlist(): Promise<WatchMutationResult> {
  await prisma.appSetting.deleteMany({ where: { key: PRICE_WATCH_KEY } })
  invalidatePriceTrend()
  return { ok: true, names: [] }
}
