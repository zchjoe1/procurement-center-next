/**
 * 2027 计划重建 · 第一阶段数据层（纯函数，不取数、不依赖页面）。
 *
 * 口径（用户 2026-12-13 改定，替换原三年加权）：
 * - 需求 = median(2024/2025/2026 出库)；只有连续两年腰斩
 *   （2025<2024*0.5 且 2026<2025*0.5）才取 2026 值；无某年用有数据的年份求中位数。
 * - 价格 = 2026 年发票加权均价（最新成交价）；无 2026 价时退回有数据年份里的最新一年。
 * - 采购量 = max(0, 需求 + 储备 − 库存)。
 *
 * ⛔ 归一只用精确物料名，不去括号合并变体——(药)/(D) 变体合并会让需求重复累加。
 */
export type YearValues = Partial<Record<2024 | 2025 | 2026, number>>

const YEARS = [2024, 2025, 2026] as const
const r2 = (n: number) => Math.round(n * 100) / 100

/** 三年（或缺年份时按有数据年份）的中位数。 */
function medianOf(values: YearValues): number | null {
  const arr = YEARS.map((y) => values[y])
    .filter((v): v is number => v != null && Number.isFinite(v))
    .sort((a, b) => a - b)
  if (!arr.length) return null
  const mid = Math.floor(arr.length / 2)
  return arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2
}

/** 出库需求中位数 + 连续两年腰斩保护。 */
export function medianDemand(values: YearValues): number {
  const a = values[2024], b = values[2025], c = values[2026]
  if (a != null && b != null && c != null && b < a * 0.5 && c < b * 0.5) return r2(c)
  return r2(medianOf(values) ?? 0)
}

/**
 * 发票价格：直接用 2026 最新成交价（用户 2026-12-13 改定）。
 *
 * 不再取三年中位数、不再需要暴涨保护——直接取最新价时氧化镧 2026 价本身就是 7571，
 * 中位数方案反而会被 2024/2025 的 8 / 23.95 拉低，解决不了「铁合金偏高」。
 * 无 2026 价时才退回有数据年份里的最新一年（2025 → 2024），完全没有数据返回 0。
 * 函数名保留 medianPrice：调用方（rebuild-plan-data）只依赖这个入口，不跟着改名。
 */
export function medianPrice(values: YearValues): number {
  for (const y of [2026, 2025, 2024] as const) {
    const v = values[y]
    if (v != null && Number.isFinite(v)) return r2(v)
  }
  return 0
}

/** 库存匹配用的名字归一：去前缀、去括号变体、去规格后缀、大写（只用于 rawmat 匹配）。
 *  cat 传物料分类；keepParens 显式指定是否保留括号（不传时：焊带/钛系列保留，其它去掉）。 */
export function stockKey(name: string, cat?: string, keepParensOverride?: boolean): string {
  let s = String(name || "")
    .replace(/（/g, "(").replace(/）/g, ")")
    .replace(/\s+/g, "")
    .toUpperCase()
  // 焊带（3601）在桥 rawmat 里走物料级分支，名字形如「焊带EQ308L/海盐中达/0.5×60」：
  // 既要脱掉「焊带 / 不锈钢焊带」前缀，也要脱掉尾部「/产地/规格」后缀。
  // ⛔ 后缀清理只对焊带名做，别误伤化工原料/矿石的「/产地/粉」写法。
  const isHarband = /^(不锈钢焊带|焊带)/.test(s)
  s = s.replace(/^(盘条|不锈钢丝|碳钢钢带|不锈钢钢带)/, "")
  if (isHarband) s = s.replace(/^(不锈钢焊带|焊带)/, "")
  // 焊带、钛系列默认保留括号：它们是不同变体，去掉括号会让多行共用同一笔汇总库存。
  // 其它分类由调用方传 keepParensOverride 决定（统一改后多数分类保留括号，
  // H04GX / 304L / TEQ304L 等需要按原汇总口径的仍传 false）。
  const keepParens = keepParensOverride ?? (isHarband || cat === "钛系列" || cat === "1501")
  if (!keepParens) s = s.replace(/\([^)]*\)/g, "")
  // 直径符号大小写都认：NC 桥 rawmat 里不锈钢丝的规格写的是大写 Φ（如 Φ2.0），
  // 以前只认小写 φ，规格去不掉 → 键对不上 → 库存/储备落到 0。
  s = s.replace(/[φΦ][\d.]+/g, "")
  if (isHarband) s = s.replace(/\/[^/]*\/[^/]*$/, "")
  s = s.replace(/\/[^/]*\/粉$/, "")
  return s
}

export type RebuildDetail = {
  category: string
  code: string
  name: string
  demandByYear: YearValues
  demand: number
  price: number
  stock: number
  reserve: number
  purchase: number
  amount: number
  note: string
}

export function purchaseOf(demand: number, reserve: number, stock: number) {
  // 需求为 0 的行（同名从属行、桥无出库行）不套公式，否则库存/储备会凭空变出采购量
  if (!(demand > 0)) return 0
  return r2(Math.max(0, demand + reserve - stock))
}

export function amountOf(purchase: number, price: number) {
  return r2(purchase * price)
}
