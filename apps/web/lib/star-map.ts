import { prisma } from "@/lib/db"
import { categoryNameOf } from "@/lib/purchase-analysis"

/**
 * 供应星图取数（服务端）：直接把新库 `purchase_invoice` 的近 3/6/12 个月
 * 真实发票聚合成画布需要的四层关系，不再使用 792KB 的静态内联快照。
 *
 * 口径：
 * - 金额用 `net_amount_cents`（采购净额，分 → 元，四舍五入到整数元）；
 * - 只算已审批发票：`src != 'nc' OR nc_status IN ('2','3')`；材料名、供应商名非空；
 * - 品类与采购报表同一套：`categoryNameOf(p2, p4)`（钢材下放二级，其余根分类）；
 * - 根层最多 10 个大类 + 尾部合并为「其他采购」，保持 11 张卡、两列版面；
 * - 每个大类只带「三个窗口各自金额前 9 的材料」并集（切窗后仍可下钻），
 *   每个材料带该窗口的全部供应商；
 * - 供应商 → 全部供货材料按窗口汇总，只带金额前 8 种 + 其余尾部聚合（金额/环比/种数）；
 * - 滚动窗口锚定在最近一个「完整月」：当月数据尚未跑完不纳入窗口，避免环比被半月数据带偏。
 */

const BASE_FILTER =
  "(COALESCE(src,'') != 'nc' OR COALESCE(nc_status,'') IN ('2','3'))"
const NAME_FILTER =
  "COALESCE(material_name,'')<>'' AND COALESCE(supplier,'')<>''"

/** 窗口键 → 月数（与页面 Period 的 7d/6w/12m 对应）。 */
export const STAR_WINDOW_MONTHS = { "3": 3, "6": 6, "12": 12 } as const
export type StarWinKey = keyof typeof STAR_WINDOW_MONTHS

/** 根层保留的大类数，尾部并入「其他采购」凑成 11 张卡（两列版面）。 */
export const STAR_TOP_CATS = 10
/** 大类页展示的材料数（页面点击下钻只到前 9；输出含三窗并集保证切窗可下钻）。 */
export const STAR_TOP_CAT_MATS = 9
/** 供应商页展示的供货材料数，超出并入「其余 N 种材料」。 */
export const STAR_TOP_SUP_MATS = 8
const OTHER_CAT = "其他采购"

export type StarSupRow = { name: string; amt: number; amtPrev: number }
export type StarMatRow = {
  name: string
  ns: number
  amt: number
  amtPrev: number
  sups: StarSupRow[]
}
export type StarCatRow = {
  cat: string
  amt: number
  amtPrev: number
  mats: number
  sups: number
  single: number
  /**
   * 当前窗口按金额降序的「三窗 top9 并集」材料行（不在当前窗口的材料为 0）。
   * 页面取前 9 展示；保留并集是为了切窗后已下钻的材料仍能取到数据。
   */
  top: StarMatRow[]
}
export type StarWin = {
  from: string
  to: string
  amt: number
  mats: number
  sups: number
  cats: StarCatRow[]
}
export type StarSupMatRow = { name: string; amt: number; amtPrev: number }
/** 某供应商在某窗口的供货材料画像：金额前 8 种 + 其余尾部聚合。 */
export type StarSupProfile = {
  amt: number
  amtPrev: number
  top: StarSupMatRow[]
  restN: number
  restAmt: number
  restPrev: number
}
export type StarMapData = {
  meta: { maxYm: string; froms: Record<StarWinKey, string> }
  w: Record<StarWinKey, StarWin>
  supMats: Record<StarWinKey, Record<string, StarSupProfile>>
}

/** 聚合用的原始行（按 ym × p2 × p4 × 材料 × 供应商 分组后的金额，单位：分）。 */
export type StarRawRow = {
  ym: string
  p2: string
  p4: string
  mat: string
  sup: string
  cents: number
}

type Cell = { amt: number; sups: Map<string, number> }
type CatAgg = { amt: number; mats: Map<string, Cell>; sups: Set<string> }
type WindowAgg = {
  amt: number
  mats: Set<string>
  sups: Set<string>
  cats: Map<string, CatAgg>
}
type CatGroup = {
  cat: string
  /** 本期金额（分） */
  amt: number
  /** 上期金额（分） */
  prevAmt: number
  /** 本期全部材料 → 金额与供应商（分） */
  mats: Map<string, Cell>
  /** 上期全部材料 → 金额与供应商（分），供材料/供应商算 amtPrev */
  prevMats: Map<string, Cell>
  supsCount: number
  single: number
}
type WindowState = {
  amt: number
  matsCount: number
  supsCount: number
  /** 金额降序（前 10 大类 + 尾部合并的「其他采购」） */
  groups: CatGroup[]
}
type WindowSpan = { from: string; to: string; prevFrom: string; prevTo: string }

function shiftMonth(ym: string, delta: number): string {
  const y = Number(ym.slice(0, 4))
  const m = Number(ym.slice(5, 7))
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7)
}

const yuan = (cents: number) => Math.round(cents / 100)

/** 当前上海时区的年月（YYYY-MM）。 */
function currentYmShanghai(now = Date.now()): string {
  return new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 7)
}

/**
 * 滚动窗口锚点：数据里的最大月份若就是当前自然月（只跑了半个月），
 * 退回上个月；否则直接用数据里的最大月份。
 */
export function latestCompleteMonth(maxYm: string, now = Date.now()): string {
  if (!maxYm) return ""
  return maxYm >= currentYmShanghai(now) ? shiftMonth(maxYm, -1) : maxYm
}

/** 近 3/6/12 月各自的本期与上期区间。 */
export function resolveStarWindows(
  last: string
): Record<StarWinKey, WindowSpan> {
  const out = {} as Record<StarWinKey, WindowSpan>
  for (const key of Object.keys(STAR_WINDOW_MONTHS) as StarWinKey[]) {
    const months = STAR_WINDOW_MONTHS[key]
    const from = shiftMonth(last, -(months - 1))
    const to = last
    out[key] = {
      from,
      to,
      prevFrom: shiftMonth(from, -months),
      prevTo: shiftMonth(from, -1),
    }
  }
  return out
}

function aggregateRange(
  byYm: Map<string, StarRawRow[]>,
  from: string,
  to: string
): WindowAgg {
  const agg: WindowAgg = {
    amt: 0,
    mats: new Set(),
    sups: new Set(),
    cats: new Map(),
  }
  for (let ym = from; ym <= to; ym = shiftMonth(ym, 1)) {
    for (const row of byYm.get(ym) ?? []) {
      const cat = categoryNameOf(row.p2, row.p4)
      agg.amt += row.cents
      agg.mats.add(row.mat)
      agg.sups.add(row.sup)
      let catAgg = agg.cats.get(cat)
      if (!catAgg) {
        catAgg = { amt: 0, mats: new Map(), sups: new Set() }
        agg.cats.set(cat, catAgg)
      }
      catAgg.amt += row.cents
      catAgg.sups.add(row.sup)
      let cell = catAgg.mats.get(row.mat)
      if (!cell) {
        cell = { amt: 0, sups: new Map() }
        catAgg.mats.set(row.mat, cell)
      }
      cell.amt += row.cents
      cell.sups.set(row.sup, (cell.sups.get(row.sup) ?? 0) + row.cents)
    }
  }
  return agg
}

function addCell(into: Map<string, Cell>, name: string, cell: Cell) {
  let cur = into.get(name)
  if (!cur) {
    cur = { amt: 0, sups: new Map() }
    into.set(name, cur)
  }
  cur.amt += cell.amt
  for (const [sup, cents] of cell.sups) {
    cur.sups.set(sup, (cur.sups.get(sup) ?? 0) + cents)
  }
}

function countSingle(mats: Map<string, Cell>): number {
  let single = 0
  for (const cell of mats.values()) if (cell.sups.size === 1) single += 1
  return single
}

/** 把一窗的本期/上期聚合按「前 10 大类 + 尾部其他采购」分组，金额降序。 */
function groupWindow(cur: WindowAgg, prev: WindowAgg): WindowState {
  const entries = [...cur.cats.entries()].sort((a, b) => b[1].amt - a[1].amt)
  const head = entries.slice(0, STAR_TOP_CATS)
  const tail = entries.slice(STAR_TOP_CATS)

  const groups: CatGroup[] = head.map(([cat, catAgg]) => ({
    cat,
    amt: catAgg.amt,
    prevAmt: prev.cats.get(cat)?.amt ?? 0,
    mats: catAgg.mats,
    prevMats: prev.cats.get(cat)?.mats ?? new Map(),
    supsCount: catAgg.sups.size,
    single: countSingle(catAgg.mats),
  }))

  if (tail.length > 0) {
    const mats = new Map<string, Cell>()
    const prevMats = new Map<string, Cell>()
    const sups = new Set<string>()
    let amt = 0
    let prevAmt = 0
    for (const [cat, catAgg] of tail) {
      amt += catAgg.amt
      prevAmt += prev.cats.get(cat)?.amt ?? 0
      for (const sup of catAgg.sups) sups.add(sup)
      for (const [mat, cell] of catAgg.mats) addCell(mats, mat, cell)
      for (const [mat, cell] of prev.cats.get(cat)?.mats ?? []) {
        addCell(prevMats, mat, cell)
      }
    }
    groups.push({
      cat: OTHER_CAT,
      amt,
      prevAmt,
      mats,
      prevMats,
      supsCount: sups.size,
      single: countSingle(mats),
    })
  }

  groups.sort((a, b) => b.amt - a.amt)
  return {
    amt: cur.amt,
    matsCount: cur.mats.size,
    supsCount: cur.sups.size,
    groups,
  }
}

/** 供应商 → 材料 → 金额（分）。 */
function suppliersOf(agg: WindowAgg): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>()
  for (const cat of agg.cats.values()) {
    for (const [mat, cell] of cat.mats) {
      for (const [sup, cents] of cell.sups) {
        let mats = out.get(sup)
        if (!mats) {
          mats = new Map()
          out.set(sup, mats)
        }
        mats.set(mat, (mats.get(mat) ?? 0) + cents)
      }
    }
  }
  return out
}

function matRowOf(
  group: CatGroup,
  mat: string,
  cell: Cell | undefined
): StarMatRow {
  if (!cell) {
    return { name: mat, ns: 0, amt: 0, amtPrev: 0, sups: [] }
  }
  const prevCell = group.prevMats.get(mat)
  const sups: StarSupRow[] = [...cell.sups.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, cents]) => ({
      name,
      amt: yuan(cents),
      amtPrev: yuan(prevCell?.sups.get(name) ?? 0),
    }))
  return {
    name: mat,
    ns: sups.length,
    amt: yuan(cell.amt),
    amtPrev: yuan(prevCell?.amt ?? 0),
    sups,
  }
}

/**
 * 纯函数：把按 (ym, p2, p4, 材料, 供应商) 分组的真实发票行聚合成星图数据。
 * 单独导出便于用固定夹具单测（不碰数据库）。
 */
export function buildStarMapData(
  rows: StarRawRow[],
  lastMonth: string
): StarMapData {
  const spans = resolveStarWindows(lastMonth)
  const keys = Object.keys(spans) as StarWinKey[]
  const first = spans["12"].prevFrom
  const byYm = new Map<string, StarRawRow[]>()
  for (const row of rows) {
    if (row.ym < first || row.ym > lastMonth) continue
    const bucket = byYm.get(row.ym)
    if (bucket) bucket.push(row)
    else byYm.set(row.ym, [row])
  }

  // 第一遍：每窗聚合 + 分组（同时留存本期/上期原始聚合供供应商画像用）
  const states = {} as Record<StarWinKey, WindowState>
  const aggs = {} as Record<StarWinKey, { cur: WindowAgg; prev: WindowAgg }>
  for (const key of keys) {
    const span = spans[key]
    const cur = aggregateRange(byYm, span.from, span.to)
    const prev = aggregateRange(byYm, span.prevFrom, span.prevTo)
    aggs[key] = { cur, prev }
    states[key] = groupWindow(cur, prev)
  }

  // 大类在三个窗口各自 top9 的并集：切窗后已下钻的材料仍能取到数据
  const unionMats = new Map<string, Set<string>>()
  for (const key of keys) {
    for (const group of states[key].groups) {
      const sorted = [...group.mats.entries()].sort((a, b) => b[1].amt - a[1].amt)
      let set = unionMats.get(group.cat)
      if (!set) {
        set = new Set()
        unionMats.set(group.cat, set)
      }
      for (const [mat] of sorted.slice(0, STAR_TOP_CAT_MATS)) set.add(mat)
    }
  }

  const w = {} as Record<StarWinKey, StarWin>
  const supMats = {} as Record<StarWinKey, Record<string, StarSupProfile>>
  const froms = {} as Record<StarWinKey, string>

  for (const key of keys) {
    const span = spans[key]
    const state = states[key]
    const { cur, prev } = aggs[key]
    froms[key] = span.from

    const cats: StarCatRow[] = state.groups.map((group) => {
      const union = unionMats.get(group.cat) ?? new Set<string>()
      const top = [...union]
        .map((mat) => matRowOf(group, mat, group.mats.get(mat)))
        .sort((a, b) => b.amt - a.amt)
      return {
        cat: group.cat,
        amt: yuan(group.amt),
        amtPrev: yuan(group.prevAmt),
        mats: group.mats.size,
        sups: group.supsCount,
        single: group.single,
        top,
      }
    })

    w[key] = {
      from: span.from,
      to: span.to,
      amt: yuan(state.amt),
      mats: state.matsCount,
      sups: state.supsCount,
      cats,
    }

    // ── 供应商 → 供货材料（前 8 种 + 其余聚合） ──
    const nowBySup = suppliersOf(cur)
    const prevBySup = suppliersOf(prev)
    const profiles: Record<string, StarSupProfile> = {}
    for (const [sup, matsMap] of nowBySup) {
      const beforeOf = (mat: string) => prevBySup.get(sup)?.get(mat) ?? 0
      const list = [...matsMap.entries()].sort((a, b) => b[1] - a[1])
      const top = list.slice(0, STAR_TOP_SUP_MATS).map(([name, cents]) => ({
        name,
        amt: yuan(cents),
        amtPrev: yuan(beforeOf(name)),
      }))
      const rest = list.slice(STAR_TOP_SUP_MATS)
      profiles[sup] = {
        amt: yuan(list.reduce((sum, [, cents]) => sum + cents, 0)),
        amtPrev: yuan(list.reduce((sum, [name]) => sum + beforeOf(name), 0)),
        top,
        restN: rest.length,
        restAmt: yuan(rest.reduce((sum, [, cents]) => sum + cents, 0)),
        restPrev: yuan(rest.reduce((sum, [name]) => sum + beforeOf(name), 0)),
      }
    }
    supMats[key] = profiles
  }

  return { meta: { maxYm: lastMonth, froms }, w, supMats }
}

/** 进程内缓存（与采购分析同范式）：发票每天同步，5 分钟陈旧窗口可接受。 */
const STAR_TTL_MS = 5 * 60 * 1000
const starCache = globalThis as unknown as {
  __starMapCache?: { at: number; data: StarMapData }
}

/** 发票同步成功后调用；清空后下次请求重查。 */
export function invalidateStarMap() {
  delete starCache.__starMapCache
}

export async function getStarMapData(): Promise<StarMapData> {
  const hit = starCache.__starMapCache
  if (hit && Date.now() - hit.at < STAR_TTL_MS) return hit.data

  const maxRows = await prisma.$queryRawUnsafe<{ m: string | null }[]>(
    `SELECT MAX(ym) AS m FROM purchase_invoice
      WHERE ${BASE_FILTER} AND ${NAME_FILTER} AND ym <> ''`
  )
  const rawMax = (maxRows[0]?.m ?? "").trim()
  if (!rawMax) {
    const emptyWin: StarWin = {
      from: "",
      to: "",
      amt: 0,
      mats: 0,
      sups: 0,
      cats: [],
    }
    const data: StarMapData = {
      meta: { maxYm: "", froms: { "3": "", "6": "", "12": "" } },
      w: { "3": emptyWin, "6": emptyWin, "12": emptyWin },
      supMats: { "3": {}, "6": {}, "12": {} },
    }
    starCache.__starMapCache = { at: Date.now(), data }
    return data
  }

  const last = latestCompleteMonth(rawMax)
  const spans = resolveStarWindows(last)
  const earliest = spans["12"].prevFrom

  const rows = await prisma.$queryRawUnsafe<
    {
      ym: string
      p2: string | null
      p4: string | null
      mat: string
      sup: string
      cents: bigint | number
    }[]
  >(
    `SELECT ym,
            substr(TRIM(COALESCE(material_code,'')),1,2) AS p2,
            substr(TRIM(COALESCE(material_code,'')),1,4) AS p4,
            material_name AS mat,
            supplier AS sup,
            SUM(net_amount_cents) AS cents
       FROM purchase_invoice
      WHERE ${BASE_FILTER} AND ${NAME_FILTER} AND ym >= ? AND ym <= ?
      GROUP BY ym, p2, p4, material_name, supplier`,
    earliest,
    last
  )

  const data = buildStarMapData(
    rows.map((row) => ({
      ym: row.ym,
      p2: (row.p2 ?? "").trim(),
      p4: (row.p4 ?? "").trim(),
      mat: row.mat,
      sup: row.sup,
      cents: Number(row.cents ?? 0),
    })),
    last
  )
  starCache.__starMapCache = { at: Date.now(), data }
  return data
}
