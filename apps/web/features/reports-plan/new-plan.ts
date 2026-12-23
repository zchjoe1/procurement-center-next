/**
 * 2027 新方案（对比用）：需求/库存/储备实时取 NC 桥，价格取本地库 2026 加权均价。
 * 归一规则照搬 inv-design/plan/verify2027/verify-2027-demand.cjs（阶段1 已验证）。
 * ⛔ 三处未定规则保守兜底：水玻璃 / 焊带 / 有色焊丝无桥分类，
 *   宽松归并项暂不合并，未匹配行一律保留草案 need 并在来源列标明。
 */
import { getAnnualPlan } from "@/lib/annual-plan-store"
import { prisma } from "@/lib/db"
import {
  fetchPlanBridgeJson,
  PlanBridgeUnavailableError,
} from "./plan-bridge"

const CAT_CODE: Record<string, string> = {
  盘元: "1201", 药芯焊丝: "1202", 不锈钢丝: "1203",
  铁合金: "1401", 钛系列: "1501", 化工: "1801", 矿石: "1701",
}

const normParen = (s: string) =>
  String(s || "").replace(/（/g, "(").replace(/）/g, ")").replace(/\s+/g, "")
/** 发票名 → 匹配键：必须按品类去前缀，才能和草案名对上（盘条H08A ↔ H08A） */
function invoiceKey(cat: string, name: string): string | null {
  const n = normParen(name)
  if (cat === "盘元") {
    let x = n.replace(/^盘条/, "")
    if (x.includes("含L")) x = x.slice(0, x.indexOf("("))
    x = x.replace("(含YT)", "(YT)").replace(/\((?:L|A2|H6)\)$/, "")
    return x || null
  }
  if (cat === "药芯焊丝") {
    if (/^碳钢钢带/.test(n)) {
      if (/0\.8-1\.0/.test(n)) return "碳钢钢带(0.8-1.0*14)"
      if (/0\.6/.test(n)) return "碳钢钢带(0.6*14/16)"
      return n.replace(/\([^)]*\)$/, "") || null
    }
    return n.replace(/\([^)]*\)$/, "") || null
  }
  if (cat === "不锈钢丝")
    return n.replace(/^不锈钢丝/, "").replace(/φ[\d.]+/g, "").replace(/\([^)]*\)$/, "") || null
  return n.replace(/\/[^/]*\/粉$/, "") || null
}

/** 草案名 → 匹配键（与测试脚本一致） */
function draftKey(cat: string, name: string, spec: string): string | null {
  const n = normParen(name)
  if (cat === "盘元") {
    let x = n
    if (x.includes("含L")) x = x.slice(0, x.indexOf("("))
    x = x.replace("(含YT)", "(YT)")
    return x || null
  }
  if (cat === "药芯焊丝") {
    if (/^碳钢钢带/.test(n)) {
      if (/0\.8-1\.0/.test(n)) return "碳钢钢带(0.8-1.0*14)"
      if (/0\.6\*14\/16/.test(n) || /0\.6\*14\/16/.test(spec)) return "碳钢钢带(0.6*14/16)"
      return "碳钢钢带(" + n + ")"
    }
    return n.replace(/\([^)]*\)$/, "") || null
  }
  if (cat === "不锈钢丝") {
    const x = n.replace(/^不锈钢丝/, "").replace(/\([^)]*\)$/, "")
    return x || null
  }
  return n || null // 粉料类精确名（含 (药)/(B)/(H) 变体）
}

/** 桥出库名 → 匹配键（与测试脚本一致；不锈钢丝只计 2.0–5.0 规格） */
function outboundKey(cat: string, name: string, spec: string): string | null {
  const n = normParen(name)
  if (cat === "盘元") return n.replace(/^盘条/, "").replace(/\((?:L|A2|H6)\)$/, "") || null
  if (cat === "药芯焊丝") {
    if (/^碳钢钢带/.test(n)) {
      const s = normParen(spec)
      if (/0\.6/.test(s)) return "碳钢钢带(0.6*14/16)"
      if (/0\.[89]|1\.0/.test(s)) return "碳钢钢带(0.8-1.0*14)"
      return null
    }
    return n || null
  }
  if (cat === "不锈钢丝") {
    const f = parseFloat(spec)
    if (!Number.isFinite(f) || f < 2.0 || f > 5.0) return null
    return n.replace(/^不锈钢丝/, "").replace(/\([^)]*\)$/, "") || null
  }
  return n || null
}

/** 桥库存物料名 → 匹配键（rawmat 名字带产地/规格后缀，需要去掉） */
function rawmatKey(cat: string, name: string): string | null {
  const n = normParen(name)
  if (cat === "盘元") return n.replace(/^盘条/, "").replace(/\((?:L|A2|H6)\)$/, "") || null
  if (cat === "药芯焊丝") {
    if (/^碳钢钢带/.test(n)) {
      if (/0\.6/.test(n)) return "碳钢钢带(0.6*14/16)"
      if (/0\.[89]|1\.0/.test(n)) return "碳钢钢带(0.8-1.0*14)"
      return n
    }
    return n.replace(/\([^)]*\)$/, "") || null
  }
  if (cat === "不锈钢丝")
    return n.replace(/^不锈钢丝/, "").replace(/φ[\d.]+/g, "").replace(/\([^)]*\)$/, "") || null
  return n.replace(/\/[^/]*\/粉$/, "") || null
}

const NO_BRIDGE_NOTE: Record<string, string> = {
  水玻璃: "桥无数据·草案保留",
  焊带: "桥无数据·草案保留",
  有色焊丝: "桥无数据·草案保留",
  包装: "桥无数据·草案保留",
  维修保障: "桥无数据·草案保留",
}

export type NewPlanRow = {
  no: number
  category: string
  name: string
  spec: string
  unit: string
  oldNeed: number
  demand: number
  stock: number
  reserve: number
  purchase: number
  price: number
  amount: number
  status: "桥匹配" | "同码去重" | "草案保留"
  note: string
  /** 仅在补行等少数行显示到来源列，不改现有行的来源文案 */
  sourceNote?: string
  bridgeNames: string[]
  priceFromBridge: boolean
}

export type NewPlan = {
  year: number
  generatedAt: string
  bridgeRows: number
  rawmatRows: number
  summary: {
    rows: number
    matched: number
    fallback: number
    matchRate: number
    oldNeed: number
    demand: number
    /** 仅桥匹配行的出库量（已同码去重），不含兜底草案 need */
    matchedDemand: number
    /** 兜底行保留的草案 need 合计 */
    fallbackNeed: number
    stock: number
    reserve: number
    purchase: number
    amount: number
  }
  rows: NewPlanRow[]
  /** NC 桥未配置或不可达时的降级标记（使用本地草案与价格构建，接口返回 200）。 */
  bridgeOffline?: boolean
  /** 降级原因说明。 */
  warning?: string
}

async function getJson(path: string) {
  return fetchPlanBridgeJson(path, 20000)
}

let cache: { at: number; data: NewPlan } | null = null

export function invalidateNewPlanCache() {
  cache = null
}

export async function buildNewPlan(force = false): Promise<NewPlan> {
  if (!force && cache && Date.now() - cache.at < 5 * 60 * 1000) return cache.data

  let outRows: unknown[][] = []
  let rawRows: unknown[][] = []
  let bridgeOffline = false
  let warning: string | undefined

  try {
    const [outbound, rawmat] = await Promise.all([
      getJson("/outbound?from=2026-01-01&to=2026-12-31&detail=true&maxLimit=5000"),
      getJson("/rawmat?src=legacy&maxLimit=1000"),
    ])
    outRows = outbound.rows ?? []
    rawRows = rawmat.rows ?? []
  } catch (error) {
    if (!(error instanceof PlanBridgeUnavailableError)) throw error
    if (cache) {
      console.warn("[plan-new] NC 桥不可用，回退旧缓存：", error.message)
      return cache.data
    }
    bridgeOffline = true
    warning =
      error.reason === "unconfigured"
        ? error.message
        : `NC 桥暂不可达，已降级为本地草案数据（${error.message}）`
    console.warn("[plan-new] NC 桥不可用，降级为本地草案：", error.message)
  }

  // 桥出库：[0]分类 [2]物料名 [3]规格 [4]数量；同归一 key 只累加一次
  const demandIndex = new Map<string, { qty: number; names: Set<string> }>()
  const catOfCode = new Map(Object.entries(CAT_CODE).map(([c, code]) => [code, c]))
  for (const x of outRows) {
    const code = String(x[0])
    const cat = catOfCode.get(code)
    if (!cat) continue
    const key = outboundKey(cat, String(x[2] ?? ""), String(x[3] ?? ""))
    const qty = Number(x[4])
    if (!key || !Number.isFinite(qty)) continue
    const ik = code + "|" + key
    const e = demandIndex.get(ik) ?? { qty: 0, names: new Set<string>() }
    e.qty += qty
    e.names.add(String(x[2]))
    demandIndex.set(ik, e)
  }

  // 桥库存/安全库存：同 key 跨规格求和
  const stockIndex = new Map<string, { stock: number; reserve: number }>()
  for (const x of rawRows) {
    const code = String(x[0])
    const cat = catOfCode.get(code)
    if (!cat) continue
    const key = rawmatKey(cat, String(x[3] ?? ""))
    if (!key) continue
    const ik = code + "|" + key
    const e = stockIndex.get(ik) ?? { stock: 0, reserve: 0 }
    e.stock += Number(x[5]) || 0
    e.reserve += Number(x[4]) || 0
    stockIndex.set(ik, e)
  }

  // 本地库：2026 年实际采购加权均价（金额÷数量）。
  // 发票名带品类前缀（盘条H08A），按 material_code 前 4 位定品类后去前缀归一键，避免串类误配。
  const invoiceRows = await prisma.$queryRawUnsafe(
    `SELECT material_code mc, material_name nm,
            CAST(SUM(CASE WHEN unit='公斤' THEN qty/1000.0 ELSE qty END) AS TEXT) q,
            CAST(SUM(total_amount_cents) AS TEXT) amt
       FROM purchase_invoice WHERE substr(ym,1,4)='2026' AND unit IN ('吨','公斤','')
      GROUP BY material_code, material_name`
  )
  const codeToCat = new Map(Object.entries(CAT_CODE).map(([c, code]) => [code, c]))
  const invoiceAgg = new Map<string, { q: number; a: number }>()
  for (const r of invoiceRows as { mc: string; nm: string; q: string; amt: string }[]) {
    const cat = codeToCat.get(String(r.mc).slice(0, 4))
    if (!cat) continue // 焊带/有色等发票无对应品类，保持草案价
    const key = invoiceKey(cat, r.nm)
    if (!key) continue
    const ik = CAT_CODE[cat] + "|" + key
    const e = invoiceAgg.get(ik) ?? { q: 0, a: 0 }
    e.q += Number(r.q) || 0
    e.a += Number(r.amt) / 100 || 0
    invoiceAgg.set(ik, e)
  }
  const priceIndex = new Map<string, number>()
  for (const [ik, e] of invoiceAgg) {
    if (e.q > 0) priceIndex.set(ik, Math.round((e.a / e.q) * 100) / 100)
  }

  // H08GX 两行：按出库明细的变体 + 产地精确归（用户确认口径，仅这两行）。
  // A2 → 宝钢；H6 + 无后缀 → 武钢；L 按 rawmat 产地库存比拆。库存/安全库存也取对应产地物料。
  const gx = { A2: 0, L: 0, H6: 0, none: 0 }
  for (const x of outRows) {
    if (String(x[0]) !== "1201") continue
    const nm = normParen(String(x[2] ?? ""))
    if (!nm.startsWith("盘条H08GX")) continue
    const qty = Number(x[4]) || 0
    if (nm.endsWith("(A2)")) gx.A2 += qty
    else if (nm.endsWith("(L)")) gx.L += qty
    else if (nm.endsWith("(H6)")) gx.H6 += qty
    else gx.none += qty
  }
  const rawStockOf = (code: string) =>
    Number((rawRows.find((r) => String(r[2]) === code) ?? [])[5]) || 0
  const gxBaoL = rawStockOf("1201012"), gxWuL = rawStockOf("1201013")
  const lShare = gxBaoL + gxWuL > 0 ? gxBaoL / (gxBaoL + gxWuL) : 0
  const round2 = (n: number) => Math.round(n * 100) / 100
  const h08gx = {
    bao: round2(gx.A2 + gx.L * lShare),
    wu: round2(gx.L * (1 - lShare) + gx.H6 + gx.none),
    stockBao: round2(rawStockOf("1201011") + gxBaoL),
    stockWu: round2(gxWuL + rawStockOf("12010200000015")),
    reserveBao: 200, // A2 120 + L(宝钢) 80
    reserveWu: 150,  // L(武钢) 150，H6 为空不取
  }

  const draft = (await getAnnualPlan(2027))?.details ?? []
  const rows: NewPlanRow[] = []
  const usedKeys = new Set<string>()
  for (const d of draft) {
    const code = CAT_CODE[d.category]
    const key = code ? draftKey(d.category, d.name, d.spec) : null
    const ik = code && key ? code + "|" + key : ""
    const bridge = ik ? demandIndex.get(ik) : undefined
    let status: NewPlanRow["status"]
    let note = ""
    let demand = d.need
    let bridgeNames: string[] = []
    if (!code || !key) {
      status = "草案保留"
      note = NO_BRIDGE_NOTE[d.category] ?? "桥无对应分类·草案保留"
    } else if (!bridge || !(bridge.qty > 0)) {
      status = "草案保留"
      note = "桥无同名物料·草案保留（宽松归并未启用）"
    } else if (usedKeys.has(ik)) {
      status = "同码去重"
      demand = 0
      note = "同归一键已在首行计入，避免重复累加"
      bridgeNames = [...bridge.names]
    } else {
      usedKeys.add(ik)
      status = "桥匹配"
      demand = Math.round(bridge.qty * 100) / 100
      bridgeNames = [...bridge.names]
    }

    const s = ik ? stockIndex.get(ik) : undefined
    let stock = s ? Math.round(s.stock * 100) / 100 : 0
    let reserve = s ? Math.round(s.reserve * 100) / 100 : 0
    const bridgePrice = ik ? priceIndex.get(ik) : undefined
    let price = bridgePrice ?? d.price
    let priceFromBridge = bridgePrice != null

    // 用户逐行核定的盘元三处修正：仅这三行，⛔ 不推广为通用变体/产地规则。
    if (d.category === "盘元" && d.name === "H08A（Y)") {
      // 挑出来的 H08A，与主行同价（发票无 (Y) 单独价）
      price = 3422.58
      priceFromBridge = true
    }
    if (d.category === "盘元" && d.name.startsWith("H08GX") &&
        (d.spec === "宝钢" || d.spec === "武钢")) {
      // 按出库变体 + 产地精确归：A2 归宝钢、H6 + 无后缀归武钢、L 按产地库存比拆
      status = "桥匹配"
      note = ""
      demand = d.spec === "宝钢" ? h08gx.bao : h08gx.wu
      stock = d.spec === "宝钢" ? h08gx.stockBao : h08gx.stockWu
      reserve = d.spec === "宝钢" ? h08gx.reserveBao : h08gx.reserveWu
      price = d.spec === "宝钢" ? 8550.8 : 5798.44
      priceFromBridge = true
    }

    const purchase = Math.max(0, Math.round((demand + reserve - stock) * 100) / 100)
    // 201 包装 / 202 其他（维修保障）是按需采购文字行：不走需求×价格，
    // 金额直接取 2026 同口径预算值（包装 3700 万 / 维修保障 348.9 万），其余字段保持 0。
    const budgetAmount =
      d.no === 201 ? 37000000 : d.no === 202 ? 3489000 : null
    rows.push({
      no: d.no, category: d.category, name: d.name, spec: d.spec, unit: d.unit,
      oldNeed: d.need, demand, stock, reserve, purchase, price,
      amount: budgetAmount ?? Math.round(purchase * price * 100) / 100,
      status, note,
      sourceNote: budgetAmount != null ? "按需采购·2026同口径" : undefined,
      bridgeNames, priceFromBridge,
    })
  }

  // 桥出库有、计划表漏的钢带 4 行：动态从出库明细取数（不写死数量），
  // 库存/储备 rawmat 无独立物料 → 0 并标注；价格取发票实价，两个 (B) 变体跟随基础牌号。
  const EXTRA_STEEL = [
    { name: "不锈钢钢带J304LA", base: "不锈钢钢带J304LA", note: "桥有出库·库存未单列" },
    { name: "不锈钢带410S", base: "不锈钢带410S", note: "桥有出库·库存未单列" },
    { name: "不锈钢钢带304L(B)", base: "不锈钢钢带304L", note: "桥有出库·库存未单列；价跟随基础304L" },
    { name: "不锈钢钢带316L(B)", base: "不锈钢钢带316L", note: "桥有出库·库存未单列；价跟随基础316L" },
  ]
  const extraQty = new Map<string, number>()
  for (const x of outRows) {
    if (String(x[0]) !== "1202") continue
    const nm = normParen(String(x[2] ?? ""))
    if (!EXTRA_STEEL.some((e) => e.name === nm)) continue
    extraQty.set(nm, (extraQty.get(nm) ?? 0) + (Number(x[4]) || 0))
  }
  let extraNo = draft.length + 1
  for (const e of EXTRA_STEEL) {
    const demand = round2(extraQty.get(e.name) ?? 0)
    if (!(demand > 0)) continue
    const bridgePrice = priceIndex.get("1202|" + e.base)
    rows.push({
      no: extraNo++, category: "药芯焊丝", name: e.name, spec: "", unit: "吨",
      oldNeed: 0, demand, stock: 0, reserve: 0,
      purchase: demand, price: bridgePrice ?? 0,
      amount: round2(demand * (bridgePrice ?? 0)),
      status: "桥匹配", note: e.note, sourceNote: e.note,
      bridgeNames: [e.name], priceFromBridge: bridgePrice != null,
    })
  }

  const sum = (read: (r: NewPlanRow) => number) => Math.round(rows.reduce((s, r) => s + read(r), 0) * 100) / 100
  const matched = rows.filter((r) => r.status !== "草案保留").length
  const data: NewPlan = {
    year: 2027,
    generatedAt: new Date().toISOString(),
    bridgeRows: outRows.length,
    rawmatRows: rawRows.length,
    summary: {
      rows: rows.length, matched, fallback: rows.length - matched,
      matchRate: rows.length ? Math.round((matched / rows.length) * 1000) / 10 : 0,
      oldNeed: sum((r) => r.oldNeed), demand: sum((r) => r.demand),
      matchedDemand: sum((r) => (r.status === "草案保留" ? 0 : r.demand)),
      fallbackNeed: sum((r) => (r.status === "草案保留" ? r.demand : 0)),
      stock: sum((r) => r.stock), reserve: sum((r) => r.reserve),
      purchase: sum((r) => r.purchase), amount: sum((r) => r.amount),
    },
    rows,
    ...(bridgeOffline ? { bridgeOffline: true, warning } : {}),
  }
  if (!bridgeOffline) {
    cache = { at: Date.now(), data }
  }
  return data
}
