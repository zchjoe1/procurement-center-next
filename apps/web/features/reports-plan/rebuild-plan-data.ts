/**
 * 2027 计划重建 · 服务端取数层：发票（价格）+ NC 桥出库（需求）+ rawmat（库存/储备）。
 * 纯口径函数来自 ./rebuild-plan，分类复用 lib/material-classes 与 lib/purchase-analysis。
 * ⛔ 只给新页面 /reports/plan-rebuild 用，不动现有计划页与老方案数据。
 */
import { prisma } from "@/lib/db"
import { categoryNameOf } from "@/lib/purchase-analysis"
import { PLAN_SPEC_2026 } from "./data/plan-spec-2026"
import { applyNeedOverrides } from "./need-overrides"
import { fetchPlanBridgeJson } from "./plan-bridge"
import { applySalesPlanNeeds } from "./sales-plan-2027-needs"
import { loadSavedSalesPlan } from "./sales-plan-storage"
import { loadPlanSnapshot, savePlanSnapshot } from "./plan-snapshot"
import {
  DEFAULT_SALES_PLAN_CATEGORIES,
  salesPlanCoverSummary,
  type SalesPlanCoverSummary,
} from "./sales-plan-2027"
import {
  amountOf,
  purchaseOf,
  stockKey,
  medianDemand,
  medianPrice,
  type YearValues,
} from "./rebuild-plan"

const YEARS = [2024, 2025, 2026] as const
// 用户在导出 Excel 里逐行核对后要求删掉的行：5 个标黄 + 10 个标蓝（有色金属）。
// 只排除名字，不碰分类规则/公式；标蓝里的「铝合金杆SAI4047」在数据里是大写 I（U+49），
// 与派工描述的小写 l 不同——按数据实际写法排除，否则这一行漏删。
const EXCLUDED_NAMES = new Set([
  // 标黄 5 行
  "盘条H08Cr2Mo", "盘条H08G", "复合粉（药）", "金属铬（JCr99A）", "镍镁合金D",
  // 标蓝 10 行（有色金属；白底的标准阴极铜/铅/锑/锡锭/锌锭保留）
  "铝硅合金AlSi20", "铝合金杆SAI4047", "铝合金杆SAl2319", "铝合金杆SAl5087",
  "铝合金杆SAl5154", "铝合金杆SAl5556A", "铝钛硼丝AlTi5B1A", "铝铜中间合金AlCu50",
  "铜磷合金CuP14", "Cu58ZnSnNiMnSi带",
  // 用户第二轮在「名称」列标红的 4 个物料（桥里没有出库数据）：铅、锑、氟化钠（药）、
  // 轻质氧化镁（一级）。按名字精确排除，一行不多删一行不少删。
  // ⛔ 别顺手排「氟化钠(药)」「轻质氧化镁(一级)」——半角括号那两个是另外的编码，
  //    桥里有出库数据（20.02 吨 / 4.14 吨，合计约 17.4 万元），不是这次要删的行。
  "铅", "锑", "氟化钠（药）", "轻质氧化镁（一级）",
  // 用户 2026-12-15 点名要删的两个：HV8000（化工原料）、不锈钢钢带304L(D)（钢带）。
  // ⛔ 别删「不锈钢钢带304L」——不带 (D) 的那行是要保留的另一条。
  "HV8000", "不锈钢钢带304L(D)",
  // 2026 发票新出现、但桥出库 0 命中的全 0 占位行（需要/库存/采购/金额均 0，备注“桥无出库”）：
  // 生产库口径下它是多出来的第 224 行；按用户 2026-12-15 决定删除。
  "不锈钢丝H0Cr15Ni8Mo1",
  // 用户 2026-12-15 点名要删的 4 行铁合金：金属锆、钽条、钨条、硼铁(B)(药)。
  // ⛔ 别删「硼铁(药)B」（用户确认保留），也别误删「钨粉」。
  "金属锆", "钽条", "钨条", "硼铁(B)(药)",
])
// 库存仍按原「去括号汇总」口径取数的特殊行：
// H04GX 桥里只有 (L) 变体；304L/TEQ304L 的括号是产地（酒钢/太钢），不是变体。
const STOCK_AGGREGATE_NAMES = new Set([
  "盘条H04GX", "不锈钢钢带304L", "不锈钢钢带TEQ304L",
])
// 桥里名字带产地/规格括号、计划行却是基础名的两行（大理石、煅烧a型氧化铝）：
// 单独按前缀汇总。⛔ 中碳锰铁(B) 不在此列——桥里没有 (B)，不能借主行库存，按自身名字取 0。
const STOCK_SPECIAL_NAMES = new Set([
  "大理石", "煅烧a型氧化铝",
])
// 用户在导出表里标红的 3 行：只改新方案的分类归属，不动全站通用分类映射
const CATEGORY_OVERRIDE: Record<string, string> = {
  "431细粉": "混合粉",
  "木粉": "矿石",
  "竹粉": "矿石",
}
// 父行顺序沿用老计划表（2026）的分类顺序；加工原材料含焊带明细与焊丝汇总，按用户口径不拆
const CATEGORY_ORDER = [
  "碳钢盘条", "钢带", "不锈钢丝", "有色金属", "化工原料", "矿石",
  "钛系列", "铁合金", "加工原材料", "混合粉", "包装材料", "其他",
] as const
const ORDER_INDEX = new Map<string, number>(CATEGORY_ORDER.map((c, i) => [c, i]))
const OTHER_ROOTS = new Set(["20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "30", "31", "32", "35", "99"])
const r2 = (n: number) => Math.round(n * 100) / 100
/** 桥出库名去掉尾部变体括号，拿到基础牌号（H08GX(L) → H08GX） */
const baseName = (nm: string) => String(nm || "").replace(/\([^)]*\)$/, "")

const COLORS: Record<string, string> = {
  碳钢盘条: "sky", 铁合金: "green", 不锈钢丝: "teal", 钢带: "violet",
  矿石: "orange", 钛系列: "indigo", 化工原料: "rose", 有色金属: "amber",
  加工原材料: "zinc", 混合粉: "fuchsia", 包装材料: "slate", 其他: "zinc",
}

export type RebuildRow = {
  no: number
  category: string
  code: string
  name: string
  spec: string
  unit: string
  price: number
  need: number
  reserve: number
  total: number
  stock: number
  qty: number
  amount: number
  years: YearValues
  source: string
}

export type RebuildCategory = {
  name: string
  qty: number
  amount: number
  rows: number
  color: string
  monthlyQty: number
  monthlyAmount: number
  quarterlyQty: number
  quarterlyAmount: number
}

export type RebuildPlanData = {
  year: number
  generatedAt: string
  rows: RebuildRow[]
  categories: RebuildCategory[]
  total: number
  detailTotal: number
  bTotal: number
  bridgeRows: number
  rawmatRows: number
  invoiceRows: number
  /** 当前生效 2027 销售计划的封面分组汇总（可选：旧快照没有该字段时导出回退默认值） */
  salesPlanSummary?: SalesPlanCoverSummary
  /** NC 桥未配置或不可达时的降级标记（API 返回 200 而非 502）。 */
  bridgeOffline?: boolean
  /** 降级原因说明。 */
  warning?: string
}

/** 构造空库/无桥时的合法降级结构，避免 /api/plan-rebuild 返回 502。 */
export function createDegradedRebuildPlanData(warning: string): RebuildPlanData {
  return {
    year: 2027,
    generatedAt: new Date().toISOString(),
    rows: [],
    categories: CATEGORY_ORDER.map((name) => ({
      name,
      qty: 0,
      amount: 0,
      rows: 0,
      color: COLORS[name] ?? "zinc",
      monthlyQty: 0,
      monthlyAmount: 0,
      quarterlyQty: 0,
      quarterlyAmount: 0,
    })),
    total: 0,
    detailTotal: 0,
    bTotal: 0,
    bridgeRows: 0,
    rawmatRows: 0,
    invoiceRows: 0,
    salesPlanSummary: salesPlanCoverSummary(DEFAULT_SALES_PLAN_CATEGORIES),
    bridgeOffline: true,
    warning,
  }
}

async function getJson(path: string) {
  // 桥冷查 outbound 约 10–12 秒、rawmat 约 4.7 秒，20 秒边界容易刚好超时；
  // 放宽到 30 秒，并配合下面的旧缓存兜底，不再让整页卡在 20 秒报错。
  return fetchPlanBridgeJson(path, 30000)
}

const CACHE_TTL_MS = 5 * 60 * 1000
const REFRESH_RETRY_MS = 30 * 1000
type PlanCacheState = {
  cache: { at: number; data: RebuildPlanData } | null
  refreshInflight: Promise<RebuildPlanData> | null
  lastRefreshAttempt: number
  epoch: number
  lastError: string | null
}

// 缓存挂在 globalThis：Next 生产构建里页面和 API 路由可能各自打进不同 chunk，
// 模块级变量互不相通；上传保存后从 API 调用失效函数必须在页面那一份也生效。
const PLAN_CACHE_KEY = "__pcn_plan_rebuild_cache_v1__"
function cacheState(): PlanCacheState {
  const g = globalThis as unknown as Record<string, unknown>
  if (!g[PLAN_CACHE_KEY]) {
    g[PLAN_CACHE_KEY] = {
      cache: null,
      refreshInflight: null,
      lastRefreshAttempt: 0,
      epoch: 0,
      lastError: null,
    } satisfies PlanCacheState
  }
  return g[PLAN_CACHE_KEY] as PlanCacheState
}

/** 上传销售计划后调用：清空缓存并作废进行中的刷新，下一次读取按新销量重算。 */
export function invalidatePlanCache() {
  const state = cacheState()
  state.epoch += 1
  state.cache = null
  state.refreshInflight = null
  state.lastRefreshAttempt = 0
  state.lastError = null
}

/** 最近一次构建是否失败（上传保存后据此决定是否返回 warning）。 */
export function getLastPlanRefreshError(): string | null {
  return cacheState().lastError
}

async function buildFreshPlanData(): Promise<RebuildPlanData> {
  // 已上传保存的销售计划（缺失/损坏时 loadSavedSalesPlan 已 warn 并返回 null，回退内置默认）
  const savedSalesPlan = await loadSavedSalesPlan()
  const invoiceRows = await prisma.$queryRawUnsafe(
    `SELECT substr(ym,1,4) y, material_code mc, material_name nm, unit, CAST(qty AS REAL) q,
            total_amount_cents amt
       FROM purchase_invoice
      WHERE (COALESCE(src,'') != 'nc' OR COALESCE(nc_status,'') IN ('2','3'))
        AND substr(ym,1,4) IN ('2024','2025','2026')`
  ) as { y: string; mc: string; nm: string; unit: string; q: string; amt: bigint | number }[]
  const qtyOf = (r: (typeof invoiceRows)[number]) =>
    (r.unit === "公斤" ? Number(r.q) / 1000 : Number(r.q)) || 0

  const [o24, o25, o26, raw] = await Promise.all([
    getJson("/outbound?from=2024-01-01&to=2024-12-31&detail=true&maxLimit=5000"),
    getJson("/outbound?from=2025-01-01&to=2025-12-31&detail=true&maxLimit=5000"),
    getJson("/outbound?from=2026-01-01&to=2026-12-31&detail=true&maxLimit=5000"),
    getJson("/rawmat?src=legacy&maxLimit=1000"),
  ])
  const outbound = { 2024: o24, 2025: o25, 2026: o26 }

  // 编码 → 名字（2026 出现最多的名字）
  const nameCount = new Map<string, Map<string, number>>()
  for (const r of invoiceRows) {
    if (r.y !== "2026") continue
    const m = nameCount.get(r.mc) ?? new Map<string, number>()
    m.set(r.nm, (m.get(r.nm) ?? 0) + 1)
    nameCount.set(r.mc, m)
  }
  const nameOf = new Map<string, string>()
  for (const [code, m] of nameCount)
    nameOf.set(code, [...m].sort((a, b) => b[1] - a[1])[0][0])

  // 精确名字分年的发票加权均价
  const priceRaw = new Map<string, { q: number; a: number }>()
  for (const r of invoiceRows) {
    const k = r.nm + "|" + r.y
    const e = priceRaw.get(k) ?? { q: 0, a: 0 }
    e.q += qtyOf(r); e.a += Number(r.amt) / 100
    priceRaw.set(k, e)
  }
  const priceByYear = new Map<string, number>()
  for (const [k, e] of priceRaw) if (e.q > 0) priceByYear.set(k, e.a / e.q)

  // 精确名字分年的桥出库量（H08GX 拆产地时按变体用）
  const demandRaw = new Map<string, number>()
  for (const y of YEARS) {
    for (const x of outbound[y].rows ?? []) {
      const nm = String(x[2] ?? "")
      demandRaw.set(nm + "|" + y, (demandRaw.get(nm + "|" + y) ?? 0) + (Number(x[4]) || 0))
    }
  }
  // 只对 H08GX / H04GX 合并变体（桥按 (L)/(A2)/(H6) 分开记但计划表要一行）；
  // ⛔ 其余物料必须按精确名取数，去括号合并 (药)/(D) 变体会导致重复累加、需求虚高
  const MERGED_BASES = ["盘条H08GX", "盘条H04GX"]
  const demandByBase = new Map<string, number>()
  for (const [k, qty] of demandRaw) {
    const at = k.lastIndexOf("|")
    const nm = k.slice(0, at)
    const b = baseName(nm)
    if (!MERGED_BASES.includes(b)) continue
    const y = k.slice(at + 1)
    const bk = b + "|" + y
    demandByBase.set(bk, (demandByBase.get(bk) ?? 0) + qty)
  }

  // rawmat 按归一名字匹配库存/储备。
  // 两套键：stockByKey 是原「去括号汇总」口径，只给 H04GX / 304L / TEQ304L 等特殊行用；
  // stockByKeepKey 保留括号（桥里每个名字各算各的），其余分类和钛系列都用它。
  const stockByKey = new Map<string, { stock: number; reserve: number }>()
  const stockByKeepKey = new Map<string, { stock: number; reserve: number }>()
  const addStock = (map: Map<string, { stock: number; reserve: number }>, k: string, x: unknown[]) => {
    if (!k) return
    const e = map.get(k) ?? { stock: 0, reserve: 0 }
    e.stock += Number(x[5]) || 0
    e.reserve += Number(x[4]) || 0
    map.set(k, e)
  }
  for (const x of raw.rows ?? []) {
    const nm = String(x[3] ?? "")
    addStock(stockByKey, stockKey(nm), x)
    addStock(stockByKeepKey, stockKey(nm, undefined, true), x)
  }
  // 两行特殊汇总：大理石（排除独立的“大理石(粗)”）、煅烧a型氧化铝（带产地括号）。
  const stockBySpecial = new Map<string, { stock: number; reserve: number }>()
  for (const x of raw.rows ?? []) {
    const nm = String(x[3] ?? "").replace(/（/g, "(").replace(/）/g, ")").trim()
    if (nm.startsWith("大理石") && !nm.startsWith("大理石(粗)")) addStock(stockBySpecial, "大理石", x)
    else if (nm.startsWith("煅烧a型氧化铝")) addStock(stockBySpecial, "煅烧a型氧化铝", x)
  }

  const codes2026 = [...nameOf.keys()]
  // 明细只列 A 类 10 类的物料名（牌号），B 类包装/其他仍只出汇总行
  const aCats: readonly string[] = CATEGORY_ORDER.slice(0, 10)
  const aCodes = codes2026.filter((c) =>
    aCats.includes(categoryNameOf(c.slice(0, 2), c.slice(0, 4))) && c.slice(0, 4) !== "3602")
  const names = [...new Set(aCodes.map((c) => nameOf.get(c)!))].filter((n) => !EXCLUDED_NAMES.has(n))
  // H08A(Y) 发票无独立编码但桥出库有独立消耗：按老表结构单独列一行
  if (!names.includes("盘条H08A(Y)") && [...demandRaw.keys()].some((k) => k.startsWith("盘条H08A(Y)|"))) {
    names.push("盘条H08A(Y)")
  }
  // 类内按物料名排序（父行分类顺序另由 CATEGORY_ORDER 控制）
  names.sort((a, b) => a.localeCompare(b, "zh-CN"))
  const catOfName = new Map<string, string>()
  for (const code of aCodes) {
    const nm = nameOf.get(code)!
    if (!catOfName.has(nm))
      catOfName.set(nm, CATEGORY_OVERRIDE[nm] ?? categoryNameOf(code.slice(0, 2), code.slice(0, 4)))
  }
  // 合并变体的牌号只让一行持有需求，避免重复累加
  const ownerByBase = new Map<string, string>()
  for (const nm of names) {
    const b = baseName(nm)
    if (!MERGED_BASES.includes(b)) continue
    if (!ownerByBase.has(b) || nm === b) ownerByBase.set(b, nm)
  }
  if (!catOfName.has("盘条H08A(Y)")) catOfName.set("盘条H08A(Y)", catOfName.get("盘条H08A") ?? "碳钢盘条")

  // 编码级发票价：H08GX 按产地取各自价格
  const priceRawByCode = new Map<string, { q: number; a: number }>()
  for (const r of invoiceRows) {
    const k = r.mc + "|" + r.y
    const e = priceRawByCode.get(k) ?? { q: 0, a: 0 }
    e.q += qtyOf(r); e.a += Number(r.amt) / 100
    priceRawByCode.set(k, e)
  }
  const priceByCode = new Map<string, number>()
  for (const [k, e] of priceRawByCode) if (e.q > 0) priceByCode.set(k, e.a / e.q)
  const priceOfCode = (code: string): YearValues => {
    const v: YearValues = {}
    for (const y of YEARS) { const p = priceByCode.get(code + "|" + y); if (p != null) v[y] = p }
    return v
  }
  // rawmat 产地物料：H08GX 按变体拆产地时用
  const originStock = (codes: string[]) => {
    let stock = 0, reserve = 0
    for (const x of raw.rows ?? []) {
      if (codes.includes(String(x[2]))) { stock += Number(x[5]) || 0; reserve += Number(x[4]) || 0 }
    }
    return { stock: r2(stock), reserve: r2(reserve) }
  }
  const lBao = originStock(["1201012"]).stock
  const lWu = originStock(["1201013"]).stock
  const lShare = lBao + lWu > 0 ? lBao / (lBao + lWu) : 0

  const rows: RebuildRow[] = []
  let no = 1
  const pushRow = (
    name: string, cat: string, code: string, demand: number, price: number,
    stock: number, reserve: number, years: YearValues, source: string
  ) => {
    rows.push({
      no: no++, category: cat, code, name, spec: PLAN_SPEC_2026[name] ?? "", unit: "吨",
      price, need: demand, reserve, total: r2(demand + reserve), stock,
      qty: purchaseOf(demand, reserve, stock), amount: 0, years, source,
    })
    rows[rows.length - 1].amount = amountOf(rows[rows.length - 1].qty, price)
  }

  for (const nm of names) {
    const cat = catOfName.get(nm) ?? "未分类"
    const years: YearValues = {}
    const b = baseName(nm)
    const merged = MERGED_BASES.includes(b)
    const source = merged ? demandByBase : demandRaw
    const key = merged ? b : nm
    for (const y of YEARS) { const v = source.get(key + "|" + y); if (v != null) years[y] = r2(v) }
    const isOwner = !merged || ownerByBase.get(b) === nm
    const demand = isOwner ? medianDemand(years) : 0
    const pv: YearValues = {}
    for (const y of YEARS) { const v = priceByYear.get(nm + "|" + y); if (v != null) pv[y] = v }
    // H08A(Y) 发票无独立编码，价格跟随 H08A（老表两行同价）
    const h08aPv: YearValues = {}
    for (const y of YEARS) { const v = priceByYear.get("盘条H08A|" + y); if (v != null) h08aPv[y] = v }
    const price = medianPrice(pv) || (nm === "盘条H08A(Y)" ? medianPrice(h08aPv) : 0)
    // 三行特殊汇总优先；H04GX/304L/TEQ304L 用原汇总键；其余用保留括号键。
    const st = (STOCK_SPECIAL_NAMES.has(nm)
      ? stockBySpecial.get(nm)
      : STOCK_AGGREGATE_NAMES.has(nm)
        ? stockByKey.get(stockKey(nm))
        : stockByKeepKey.get(stockKey(nm, undefined, true))) ?? { stock: 0, reserve: 0 }

    if (nm === "盘条H08GX") {
      // 按变体 + 产地拆两行：A2→宝钢；L 按 rawmat 产地库存比拆；H6/其它变体→武钢；两行合计守恒
      const baoYears: YearValues = {}, wuYears: YearValues = {}
      for (const y of YEARS) {
        let a2 = 0, l = 0, other = 0
        for (const [k, qty] of demandRaw) {
          if (!k.endsWith("|" + y) || !k.startsWith("盘条H08GX")) continue
          const variant = k.slice(0, k.lastIndexOf("|"))
          if (/\(A2\)$/.test(variant)) a2 += qty
          else if (/\(L\)$/.test(variant)) l += qty
          else other += qty
        }
        if (a2 || l) baoYears[y] = r2(a2 + l * lShare)
        if (other || l) wuYears[y] = r2(other + l * (1 - lShare))
      }
      // 按变体加权占比拆，保证两行都是非负值且合计守恒
      const baoW = medianDemand(baoYears), wuW = medianDemand(wuYears)
      const denom = baoW + wuW
      const baoDemand = denom > 0 ? r2((demand * baoW) / denom) : 0
      const wuDemand = r2(demand - baoDemand)
      const baoSt = originStock(["1201011", "1201012"])
      const wuSt = originStock(["1201013", "12010200000015"])
      pushRow("盘条H08GX（宝钢）", cat, "1201011", baoDemand,
        medianPrice(priceOfCode("12010200000020")) || price, baoSt.stock, baoSt.reserve, baoYears,
        "按变体+产地拆：A2/L宝钢")
      pushRow("盘条H08GX（武钢）", cat, "1201013", wuDemand,
        medianPrice(priceOfCode("12010200000075")) || price, wuSt.stock, wuSt.reserve, wuYears,
        "按变体+产地拆：L/H6武钢")
    } else {
      pushRow(nm, cat, "", demand, price, r2(st.stock), r2(st.reserve), years,
        demand === 0 ? (Object.keys(years).length ? "需求归至同牌号主行" : "桥无出库")
          : nm === "盘条H08A(Y)" ? "H08A挑选量·价跟随H08A" : "")
    }
  }

  // 焊丝（3602）：反包材料无出库、原按 2026 发票金额做类别汇总行。
  // 2026-12-21 按老板要求删掉「焊丝T492T1-1C1A（反包）」这 3000 多万一行，
  // 不再从 3602 发票生成任何反包汇总行（明细与分类合计同步不计）。

  // B 类：包装材料 / 其他 15 类，按 2026 发票实际金额
  const bTotalOf = (codes: Set<string>) => {
    let cents = 0
    for (const r of invoiceRows) if (r.y === "2026" && codes.has(r.mc.slice(0, 2))) cents += Number(r.amt)
    return r2(cents / 100)
  }
  const bPack = bTotalOf(new Set(["19"]))
  const bOther = bTotalOf(OTHER_ROOTS)
  rows.push({ no: no++, category: "包装材料", code: "—", name: "包装材料（不列明细）", spec: "", unit: "吨",
    price: 0, need: 0, reserve: 0, total: 0, stock: 0, qty: 0, amount: bPack, years: {}, source: "2026 发票实际金额" })
  rows.push({ no: no++, category: "其他", code: "—", name: "其他 15 类（不列明细）", spec: "", unit: "吨",
    price: 0, need: 0, reserve: 0, total: 0, stock: 0, qty: 0, amount: bOther, years: {}, source: "2026 发票实际金额" })

  // 只调整父行/明细行的先后顺序，不动任何数据、公式与金额
  rows.sort((a, b) => (ORDER_INDEX.get(a.category) ?? 99) - (ORDER_INDEX.get(b.category) ?? 99))
  rows.forEach((r, i) => { r.no = i + 1 })
  // 2026-12-18 需要数量口径：排序/编号后先按销售计划销量×消耗量 + 三年出库结构自动分摊，
  // 再覆盖仍由用户手调固定 5 行（H08GX 两行 + 水玻璃三行）；均只改 need 并重算 total/qty/amount。
  applySalesPlanNeeds(rows, savedSalesPlan)
  applyNeedOverrides(rows)

  const categories: RebuildCategory[] = CATEGORY_ORDER.map((name) => {
    const group = rows.filter((r) => r.category === name)
    const qty = r2(group.reduce((s, r) => s + r.qty, 0))
    const amount = r2(group.reduce((s, r) => s + r.amount, 0))
    return {
      name, qty, amount, rows: group.length, color: COLORS[name] ?? "zinc",
      monthlyQty: r2(qty / 12), monthlyAmount: r2(amount / 12),
      quarterlyQty: r2(qty / 4), quarterlyAmount: r2(amount / 4),
    }
  })

  const data: RebuildPlanData = {
    year: 2027, generatedAt: new Date().toISOString(), rows, categories,
    total: r2(rows.reduce((s, r) => s + r.amount, 0)),
    detailTotal: r2(rows.filter((r) => r.code !== "—").reduce((s, r) => s + r.amount, 0)),
    bTotal: r2(bPack + bOther),
    bridgeRows: (o24.rows ?? []).length + (o25.rows ?? []).length + (o26.rows ?? []).length,
    rawmatRows: (raw.rows ?? []).length,
    invoiceRows: invoiceRows.length,
    salesPlanSummary: salesPlanCoverSummary(
      savedSalesPlan?.categories?.length
        ? savedSalesPlan.categories
        : DEFAULT_SALES_PLAN_CATEGORIES
    ),
  }
  return data
}

function startPlanRefresh(): Promise<RebuildPlanData> {
  const state = cacheState()
  if (state.refreshInflight) return state.refreshInflight
  state.lastRefreshAttempt = Date.now()
  const epoch = state.epoch
  const tracked = buildFreshPlanData()
    .then(async (data) => {
      if (epoch === state.epoch) {
        state.cache = { at: Date.now(), data }
        state.lastError = null
        try {
          await savePlanSnapshot(data)
        } catch (error) {
          console.warn("[plan-rebuild] 写计划结果快照失败（不影响本次返回）：", error)
        }
      }
      return data
    })
    .catch((error) => {
      if (epoch === state.epoch) {
        state.lastError = error instanceof Error ? error.message : String(error)
      }
      throw error
    })
    .finally(() => {
      if (epoch === state.epoch) state.refreshInflight = null
    })
  state.refreshInflight = tracked
  return tracked
}

/**
 * 2027 重建计划数据入口。
 * - 内存缓存新鲜（<5 分钟）→ 直接返回；
 * - 缓存为空但磁盘有快照 → 先返回快照（秒开，不等桥），并后台刷新；
 * - 缓存过期 → 先返回旧缓存并在后台刷新（沿用 30 秒重试节流/防并发）；
 * - 从无缓存也无快照（首次部署）→ 等一次构建，成功后写快照；
 * - `force=true`（/api/plan-rebuild?refresh=1、上传保存后）→ 等新构建；失败有缓存或快照就回退，不 502。
 */
export async function buildRebuildPlanData(force = false): Promise<RebuildPlanData> {
  const state = cacheState()
  if (!force) {
    if (state.cache) {
      if (Date.now() - state.cache.at < CACHE_TTL_MS) return state.cache.data
      if (!state.refreshInflight && Date.now() - state.lastRefreshAttempt >= REFRESH_RETRY_MS) {
        void startPlanRefresh().catch((error) => {
          console.warn("后台刷新重建计划数据失败（继续使用旧缓存）", error)
        })
      }
      return state.cache.data
    }

    // 内存为空（重启/上传后清缓存）：先读磁盘快照立即返回，再后台刷新
    const snapshot = await loadPlanSnapshot()
    if (snapshot) {
      const cachedAfterRead = cacheState().cache
      if (cachedAfterRead) return cachedAfterRead.data
      state.cache = { at: Date.now(), data: snapshot }
      if (!state.refreshInflight && Date.now() - state.lastRefreshAttempt >= REFRESH_RETRY_MS) {
        void startPlanRefresh().catch((error) => {
          console.warn("后台刷新重建计划数据失败（继续使用旧快照）", error)
        })
      }
      return snapshot
    }
  }
  try {
    return await startPlanRefresh()
  } catch (error) {
    const cached = cacheState().cache
    const fallback = cached ? cached.data : await loadPlanSnapshot()
    if (fallback) {
      console.warn("重建计划数据刷新失败（回退旧缓存/快照）", error)
      if (!cacheState().cache) cacheState().cache = { at: Date.now(), data: fallback }
      return fallback
    }
    throw error
  }
}
