import { prisma } from "@/lib/db"
import { rootClassName } from "@/lib/material-classes"

/**
 * 采购分析的取数（服务端首屏用）。
 *
 * 口径完全对齐老项目 `lib/report-builders.js` 的「决策分析 · 采购报表」：
 * 读的是 **NC 发票明细**（`purchase_invoice`，25 万行），不是合同台账。
 * 台账页回答「这一单在哪」，这里回答「钱花在哪类材料、走什么方式、给谁」，
 * 两者数据源不同、不能互相替代。
 *
 * ⛔ 基础过滤必须带上：`src != 'nc' OR nc_status IN ('2','3')`。NC 同步会写草稿态单据，
 *    不过滤会把未生效的发票算进采购额（实测新库当前全部命中，但护栏不能省）。
 * ⛔ 金额一律「分」进、「万元」出，四舍五入到整数。
 * ⛔ 单据数必须 COUNT(DISTINCT invoice_no)，**绝不能数明细行**：2026 年自主公开招标
 *    179 单却有 1.5 万行（大量零星小件合并开票），按行它排第一、按金额只占 5%。
 */

const BASE_FILTER = "(COALESCE(src,'') != 'nc' OR COALESCE(nc_status,'') IN ('2','3'))"

/** 采购方式老名归并：只改展示名，不动库里的原值（要留着可溯源）。 */
const METHOD_CASE = `CASE COALESCE(NULLIF(TRIM(purchase_method),''),'(未标注)')
    WHEN '友好协商' THEN '询比价采购'
    WHEN '公开招标采购' THEN '自主公开招标'
    WHEN '邀标采购+竞争性谈判' THEN '邀请招标'
    ELSE COALESCE(NULLIF(TRIM(purchase_method),''),'(未标注)')
  END`

/**
 * 供应商排行「数量（吨）」聚合口径（2026-12-26 定稿）：
 * · unit='吨' → qty
 * · unit='公斤'/'千克'/'kg'/'KG' → qty / 1000
 * · NC 同步会丢 unit（2026 年 7,556 行 / 21,676.8 万元）：qty>0 且单价 ≥100 元/单位按吨计；
 *   单价 <100 元/单位的是托盘、纸箱、标签、打包膜等按张/只/个计件，不能算吨。
 * · 9900 编码族是运杂费/委托加工费/制版费等费用虚拟物料，不是实物吨位，一律排除。
 * 用于供应商排行与品类构成展示的吨数；下方「材料单价异常」仍严格限定 unit='吨'，口径不动。
 */
export const SUPPLIER_TONS_CASE = `CASE
    WHEN TRIM(COALESCE(material_code,'')) LIKE '9900%' THEN 0
    WHEN TRIM(unit) = '吨' AND CAST(qty AS REAL) > 0
      THEN CAST(qty AS REAL)
    WHEN TRIM(unit) IN ('公斤','千克','KG','kg') AND CAST(qty AS REAL) > 0
      THEN CAST(qty AS REAL) / 1000.0
    WHEN TRIM(COALESCE(unit,'')) = '' AND CAST(qty AS REAL) > 0
      AND total_amount_cents / 100.0 / CAST(qty AS REAL) >= 100
      THEN CAST(qty AS REAL)
    ELSE 0 END`

/** 钢材下放二级：它占采购额一半以上，一个切片顶掉半张图，而三类单价差 9 倍。 */
const STEEL_L2: Record<string, string> = {
  "1201": "碳钢盘条",
  "1202": "钢带",
  "1203": "不锈钢丝",
  "1299": "焊丝盘圆（过渡）",
}

const WAN = 100 * 10000
const wan = (cents: number | bigint | null | undefined) =>
  Math.round(Number(cents ?? 0) / WAN)

/**
 * 品类归一的唯一口径：钢材二级下放 + 其余按根分类。
 * 首页按年采购趋势复用本函数，保证与采购分析页「品类构成」卡同一套归并，
 * 避免两处各写一份 STEEL_L2 导致口径漂移。
 */
export function categoryNameOf(p2: string, p4: string): string {
  return p2 === "12" && STEEL_L2[p4] ? STEEL_L2[p4] : rootClassName(p2)
}

export type PurchaseGroupRow = {
  name: string
  cents: number
  n: number
  /** 采购吨数（口径见 SUPPLIER_TONS_CASE）。 */
  tons?: number
  share: number
}

export type PurchaseTrendPoint = {
  key: string
  label: string
  /** 价税合计（万元） */
  amount: number
  /** 无税金额（万元） */
  net: number
  /** 税额（万元） */
  tax: number
  /** 明细行数 */
  rows: number
}

export type PurchaseAnomaly = {
  material: string
  supplier: string
  ym: string
  /** 当月加权均价（元/吨） */
  price: number
  /** 该供应商该材料的历史中位单价（元/吨） */
  median: number
  ratio: number
  qty: number
  /** 多付金额（万元） */
  extra: number
}

/**
 * 进程内缓存（质量摘要同款范式）：25 万行发票的 8 组聚合每次 SSR 都跑一遍要 ~0.5s，
 * 采购分析页切换会明显卡顿。发票由后台任务每天同步，5 分钟陈旧窗口可接受。
 * ⛔ 挂 globalThis：dev 热重载会重新求值模块，闭包变量留不住。
 * ⛔ 同步成功后必须调 invalidatePurchaseAnalysis()，否则改了数据报表不刷新。
 */
const ANALYSIS_TTL_MS = 5 * 60 * 1000
const analysisCache = globalThis as unknown as {
  __purchaseAnalysisCache?: Map<string, { at: number; data: Awaited<ReturnType<typeof computePurchaseAnalysis>> }>
}

/** 写路径（invoice-sync）同步成功后调用；清全部年份，避免漏掉「最新年」漂移。 */
export function invalidatePurchaseAnalysis() {
  delete analysisCache.__purchaseAnalysisCache
}

export async function getPurchaseAnalysis(targetYear?: string) {
  // key 只接受 4 位数字年份；任意 ?year= 不造新 key，归一为默认。
  const key = /^\d{4}$/.test(targetYear ?? "") ? targetYear! : "__default__"
  const store = (analysisCache.__purchaseAnalysisCache ??= new Map())
  const hit = store.get(key)
  if (hit && Date.now() - hit.at < ANALYSIS_TTL_MS) return hit.data

  const data = await computePurchaseAnalysis(targetYear)
  // 顺手清理过期条目，避免 Map 无界增长（正常每年一个 key，异常年份已归一）。
  const now = Date.now()
  for (const [k, entry] of store) {
    if (now - entry.at >= ANALYSIS_TTL_MS) store.delete(k)
  }
  store.set(key, { at: now, data })
  return data
}

async function computePurchaseAnalysis(targetYear?: string) {
  const yearRows = await prisma.$queryRawUnsafe<{ y: string }[]>(
    `SELECT DISTINCT substr(ym,1,4) AS y FROM purchase_invoice
      WHERE ${BASE_FILTER} AND ym <> '' ORDER BY y`
  )
  const years = yearRows.map((row) => row.y)
  const year =
    targetYear && years.includes(targetYear)
      ? targetYear
      : (years[years.length - 1] ?? "")

  /* ---------- 月度趋势：发票日期口径的采购额 ----------
     范围含**上一年**：环形卡的「较上一期」要拿去年同月比，只查当年会算成 0
     并显示成 "New"。当年那份单独切出来给四卡和趋势图，口径不变。 */
  const prevYear = year ? String(Number(year) - 1) : ""
  const trendRows = await prisma.$queryRawUnsafe<
    {
      ym: string
      cents: bigint | number
      net: bigint | number
      tax: bigint | number
      rows: bigint | number
    }[]
  >(
    `SELECT ym, SUM(total_amount_cents) AS cents, SUM(net_amount_cents) AS net,
            SUM(tax_amount_cents) AS tax, COUNT(*) AS rows
       FROM purchase_invoice
      WHERE ${BASE_FILTER} AND ym >= ? AND ym <= ?
      GROUP BY ym ORDER BY ym`,
    `${prevYear}-01`,
    `${year}-12`
  )
  const pointOf = (row: (typeof trendRows)[number]): PurchaseTrendPoint => ({
    key: row.ym,
    label: `${Number(row.ym.slice(5))}月`,
    amount: wan(row.cents),
    net: wan(row.net),
    tax: wan(row.tax),
    rows: Number(row.rows ?? 0),
  })
  const trend: PurchaseTrendPoint[] = trendRows
    .filter((row) => row.ym.startsWith(`${year}-`))
    .map(pointOf)
  const trendPrev: PurchaseTrendPoint[] = trendRows
    .filter((row) => prevYear && row.ym.startsWith(`${prevYear}-`))
    .map(pointOf)

  /* ---------- KPI ---------- */
  const kpiRows = await prisma.$queryRawUnsafe<
    {
      rows: bigint | number
      docs: bigint | number
      total: bigint | number
      net: bigint | number
      tax: bigint | number
    }[]
  >(
    `SELECT COUNT(*) AS rows, COUNT(DISTINCT invoice_no) AS docs,
            SUM(total_amount_cents) AS total,
            SUM(net_amount_cents) AS net,
            SUM(tax_amount_cents) AS tax
       FROM purchase_invoice
      WHERE ${BASE_FILTER} AND ym LIKE ?`,
    `${year}-%`
  )
  const k = kpiRows[0]
  const totalCents = Number(k?.total ?? 0)
  const netCents = Number(k?.net ?? 0)
  const taxCents = Number(k?.tax ?? 0)
  const rowCount = Number(k?.rows ?? 0)
  const docCount = Number(k?.docs ?? 0)

  /* 环比：最后一个月 vs 上一个月（老项目 KPI 卡的「环比」口径） */
  const last = trend[trend.length - 1]
  const prev = trend[trend.length - 2]
  const mom = last && prev && prev.amount > 0
    ? ((last.amount - prev.amount) / prev.amount) * 100
    : null

  /* ---------- 品类构成：物料编码前 2 位 → 根分类，钢材下放二级，封顶 11 项 ---------- */
  const catRows = await prisma.$queryRawUnsafe<
    { p2: string; p4: string; cents: bigint | number }[]
  >(
    `SELECT substr(TRIM(COALESCE(material_code,'')),1,2) AS p2,
            substr(TRIM(COALESCE(material_code,'')),1,4) AS p4,
            SUM(total_amount_cents) AS cents
       FROM purchase_invoice
      WHERE ${BASE_FILTER} AND ym LIKE ?
      GROUP BY p2, p4 ORDER BY cents DESC`,
    `${year}-%`
  )
  const merged = new Map<string, { name: string; cents: number; n: number }>()
  for (const row of catRows) {
    const cents = Number(row.cents ?? 0)
    if (!cents) continue
    const p2 = (row.p2 ?? "").trim()
    const p4 = (row.p4 ?? "").trim()
    const sub = p2 === "12" && STEEL_L2[p4] ? STEEL_L2[p4] : ""
    const name = sub || rootClassName(p2)
    const key = sub ? `p4:${p4}` : `p2:${name}`
    const cur = merged.get(key)
    if (cur) cur.cents += cents
    else merged.set(key, { name, cents, n: 0 })
  }
  const catAll = [...merged.values()].sort((a, b) => b.cents - a.cents)
  const catTotal = catAll.reduce((sum, row) => sum + row.cents, 0)
  const CAT_TOP = 11
  const catHead = catAll.length > CAT_TOP + 1 ? catAll.slice(0, CAT_TOP) : catAll
  const catRest = catAll.slice(CAT_TOP)
  const categories: PurchaseGroupRow[] = catHead.map((row) => ({
    name: row.name,
    cents: row.cents,
    n: row.n,
    share: catTotal > 0 ? (row.cents / catTotal) * 100 : 0,
  }))
  if (catRest.length > 0) {
    const restCents = catRest.reduce((sum, row) => sum + row.cents, 0)
    categories.push({
      name: `其他 ${catRest.length} 类`,
      cents: restCents,
      n: 0,
      share: catTotal > 0 ? (restCents / catTotal) * 100 : 0,
    })
  }

  /* ---------- 采购方式（单据数按 invoice_no 去重）---------- */
  const methodRows = await prisma.$queryRawUnsafe<
    { name: string; cents: bigint | number; docs: bigint | number }[]
  >(
    `WITH m AS (
       SELECT ${METHOD_CASE} AS name, total_amount_cents AS cents, invoice_no
         FROM purchase_invoice WHERE ${BASE_FILTER} AND ym LIKE ?
     )
     SELECT name, SUM(cents) AS cents, COUNT(DISTINCT invoice_no) AS docs
       FROM m GROUP BY name ORDER BY cents DESC`,
    `${year}-%`
  )
  const methodTotal = methodRows.reduce((sum, row) => sum + Number(row.cents ?? 0), 0)
  const methods: PurchaseGroupRow[] = methodRows.map((row) => ({
    name: row.name,
    cents: Number(row.cents ?? 0),
    n: Number(row.docs ?? 0),
    share: methodTotal > 0 ? (Number(row.cents ?? 0) / methodTotal) * 100 : 0,
  }))

  /* ---------- 供应商 TOP10 ---------- */
  const supRows = await prisma.$queryRawUnsafe<
    {
      name: string
      cents: bigint | number
      docs: bigint | number
      tons: bigint | number
    }[]
  >(
    `SELECT supplier AS name, SUM(total_amount_cents) AS cents,
            COUNT(DISTINCT invoice_no) AS docs,
            SUM(${SUPPLIER_TONS_CASE}) AS tons
       FROM purchase_invoice
      WHERE ${BASE_FILTER} AND ym LIKE ? AND supplier <> ''
      GROUP BY supplier ORDER BY cents DESC`,
    `${year}-%`
  )
  const supTotal = supRows.reduce((sum, row) => sum + Number(row.cents ?? 0), 0)
  const suppliers: PurchaseGroupRow[] = supRows.map((row) => ({
    name: row.name,
    cents: Number(row.cents ?? 0),
    n: Number(row.docs ?? 0),
    tons: Number(row.tons ?? 0),
    share: supTotal > 0 ? (Number(row.cents ?? 0) / supTotal) * 100 : 0,
  }))

  /* ---------- 材料单价异常 ----------
     口径（与老项目 2026-11-05 定稿一致）：
     · 只取 unit='吨' 且 qty>0 —— 吨才有可比单价，只/张计的材料不参与；
     · 按「材料 × 供应商」分组算月度加权均价，**不能只按材料** ——
       同一材料不同供应商有系统性价差（盘条H08GX 成都 8,550 vs 新疆 3,700），
       只按材料算中位会把少数派每月都判成「涨价」；
     · 历史中位至少 4 个月才认；
     · 双门槛：单价 ≥ 中位×1.2 **且** 多付 ≥ 10 万，缺一不可。 */
  const priceRows = await prisma.$queryRawUnsafe<
    {
      material: string
      supplier: string
      ym: string
      cents: bigint | number
      qty: number
    }[]
  >(
    `SELECT material_name AS material, supplier, ym,
            SUM(total_amount_cents) AS cents, SUM(CAST(qty AS REAL)) AS qty
       FROM purchase_invoice
      WHERE ${BASE_FILTER} AND ym LIKE ? AND unit = '吨'
        AND CAST(qty AS REAL) > 0 AND material_name <> '' AND supplier <> ''
      GROUP BY material_name, supplier, ym
     HAVING SUM(CAST(qty AS REAL)) > 0`,
    `${year}-%`
  )

  const series = new Map<string, { material: string; supplier: string; items: { ym: string; price: number; qty: number }[] }>()
  for (const row of priceRows) {
    const qty = Number(row.qty ?? 0)
    if (qty <= 0) continue
    const key = `${row.material}\u0001${row.supplier}`
    const bucket = series.get(key) ?? {
      material: row.material,
      supplier: row.supplier,
      items: [],
    }
    bucket.items.push({
      ym: row.ym,
      price: Number(row.cents ?? 0) / 100 / qty,
      qty,
    })
    series.set(key, bucket)
  }

  const anomalies: PurchaseAnomaly[] = []
  for (const bucket of series.values()) {
    if (bucket.items.length < 4) continue
    const prices = bucket.items.map((x) => x.price).sort((a, b) => a - b)
    const median = prices[Math.floor(prices.length / 2)] || 0
    if (!median) continue
    for (const item of bucket.items) {
      const ratio = item.price / median
      const extra = (item.price - median) * item.qty
      if (ratio >= 1.2 && extra >= 100000) {
        anomalies.push({
          material: bucket.material,
          supplier: bucket.supplier,
          ym: item.ym,
          price: Math.round(item.price),
          median: Math.round(median),
          ratio: Math.round(ratio * 100) / 100,
          qty: Math.round(item.qty),
          extra: Math.round(extra / 10000),
        })
      }
    }
  }
  anomalies.sort((a, b) => b.extra - a.extra)

  /* ---------- 品类构成（按月，供期间切换用）----------
     与整年那份同一套归并规则（根分类 + 钢材下放二级），只是多带一维 ym。 */
  const catTrendRows = await prisma.$queryRawUnsafe<
    { ym: string; p2: string; p4: string; cents: bigint | number; tons: number }[]
  >(
    `SELECT ym,
            substr(TRIM(COALESCE(material_code,'')),1,2) AS p2,
            substr(TRIM(COALESCE(material_code,'')),1,4) AS p4,
            SUM(total_amount_cents) AS cents,
            SUM(${SUPPLIER_TONS_CASE}) AS tons
       FROM purchase_invoice
      WHERE ${BASE_FILTER} AND ym >= ? AND ym <= ?
      GROUP BY ym, p2, p4`,
    `${prevYear}-01`,
    `${year}-12`
  )

  const categoryTrend: Record<
    string,
    { name: string; cents: number; tons: number }[]
  > = {}
  const categoryTrendPrev: Record<
    string,
    { name: string; cents: number; tons: number }[]
  > = {}
  for (const row of catTrendRows) {
    const cents = Number(row.cents ?? 0)
    if (!cents) continue
    const tons = Number(row.tons ?? 0)
    const p2 = (row.p2 ?? "").trim()
    const p4 = (row.p4 ?? "").trim()
    const sub = p2 === "12" && STEEL_L2[p4] ? STEEL_L2[p4] : ""
    const name = sub || rootClassName(p2)
    const target = row.ym.startsWith(`${year}-`) ? categoryTrend : categoryTrendPrev
    const bucket = target[row.ym] ?? []
    const hit = bucket.find((item) => item.name === name)
    if (hit) {
      hit.cents += cents
      hit.tons += tons
    } else bucket.push({ name, cents, tons })
    target[row.ym] = bucket
  }

  /* ---------- 采购方式 × 品类 × 月（下钻表用）----------
     三维一起聚合，父行是采购方式、子行是品类，每列一个月。
     ⛔ 不能在 JS 里拿「年度方式合计」和「年度品类合计」拼 — 那样每个月的
        格子数只能靠分摊，是编数。 */
  const mcmRows = await prisma.$queryRawUnsafe<
    { ym: string; method: string; p2: string; p4: string; cents: bigint | number }[]
  >(
    `SELECT ym, ${METHOD_CASE} AS method,
            substr(TRIM(COALESCE(material_code,'')),1,2) AS p2,
            substr(TRIM(COALESCE(material_code,'')),1,4) AS p4,
            SUM(total_amount_cents) AS cents
       FROM purchase_invoice
      WHERE ${BASE_FILTER} AND ym >= ? AND ym <= ?
      GROUP BY ym, method, p2, p4`,
    `${prevYear}-01`,
    `${year}-12`
  )

  const methodCategoryMonthly: Record<
    string,
    Record<string, { name: string; cents: number }[]>
  > = {}
  for (const row of mcmRows) {
    const cents = Number(row.cents ?? 0)
    if (!cents) continue
    const p2 = (row.p2 ?? "").trim()
    const p4 = (row.p4 ?? "").trim()
    const sub = p2 === "12" && STEEL_L2[p4] ? STEEL_L2[p4] : ""
    const name = sub || rootClassName(p2)
    const byMonth = methodCategoryMonthly[row.method] ?? {}
    const bucket = byMonth[row.ym] ?? []
    const hit = bucket.find((item) => item.name === name)
    if (hit) hit.cents += cents
    else bucket.push({ name, cents })
    byMonth[row.ym] = bucket
    methodCategoryMonthly[row.method] = byMonth
  }

  /* ---------- 采购方式 → 品类（下钻表的子行）---------- */
  const methodCatRows = await prisma.$queryRawUnsafe<
    { method: string; p2: string; p4: string; cents: bigint | number; n: bigint | number }[]
  >(
    `WITH m AS (
       SELECT ${METHOD_CASE} AS method,
              TRIM(COALESCE(material_code,'')) AS code,
              total_amount_cents AS cents
         FROM purchase_invoice
        WHERE ${BASE_FILTER} AND ym LIKE ?
     )
     SELECT method, substr(code,1,2) AS p2, substr(code,1,4) AS p4,
            SUM(cents) AS cents, COUNT(*) AS n
       FROM m GROUP BY method, p2, p4 ORDER BY cents DESC`,
    `${year}-%`
  )

  const methodCats = new Map<string, Map<string, { name: string; cents: number; n: number }>>()
  for (const row of methodCatRows) {
    const cents = Number(row.cents ?? 0)
    if (!cents) continue
    const p2 = (row.p2 ?? "").trim()
    const p4 = (row.p4 ?? "").trim()
    const sub = p2 === "12" && STEEL_L2[p4] ? STEEL_L2[p4] : ""
    const name = sub || rootClassName(p2)
    const key = sub ? `p4:${p4}` : `p2:${name}`
    const bucket = methodCats.get(row.method) ?? new Map()
    const cur = bucket.get(key)
    if (cur) {
      cur.cents += cents
      cur.n += Number(row.n ?? 0)
    } else {
      bucket.set(key, { name, cents, n: Number(row.n ?? 0) })
    }
    methodCats.set(row.method, bucket)
  }

  const methodCategories = [...methodCats.entries()]
    .map(([method, bucket]) => {
      const list = [...bucket.values()].sort((a, b) => b.cents - a.cents)
      const methodTotal = list.reduce((acc, item) => acc + item.cents, 0)
      return {
        method,
        cents: methodTotal,
        categories: list.slice(0, 8).map((item) => ({
          name: item.name,
          cents: item.cents,
          n: item.n,
          share: methodTotal > 0 ? (item.cents / methodTotal) * 100 : 0,
        })),
      }
    })
    .sort((a, b) => b.cents - a.cents)

  return {
    year,
    years,
    trend,
    trendPrev,
    kpi: {
      total: wan(totalCents),
      net: wan(netCents),
      tax: wan(taxCents),
      rowCount,
      docCount,
      netPct: totalCents > 0 ? (netCents / totalCents) * 100 : null,
      taxPct: netCents > 0 ? (taxCents / netCents) * 100 : null,
      perDoc: docCount > 0 ? wan(totalCents / docCount) : 0,
      mom,
      momMonth: last?.key ?? "",
    },
    categories,
    categoryTrend,
    categoryTrendPrev,
    methods,
    methodCategories,
    methodCategoryMonthly,
    suppliers,
    anomalies: anomalies.slice(0, 10),
    anomalyTotal: anomalies.length,
  }
}

/** 计算体的返回契约（缓存包装层 getPurchaseAnalysis 与下游组件共用同一类型）。 */
export type PurchaseAnalysis = Awaited<ReturnType<typeof computePurchaseAnalysis>>
