/**
 * 标准上传的纯规则：从老项目 lib/stdparse.js 搬来，只取「上传写库」用得到的部分。
 *
 * ⛔ 不搬视觉识别（老项目那条链路要 callVisionLLM + pdfjs，新栈没有）；
 *    这里只管归一化、品类归判、冲突分档、文本合并，都是可单测的纯函数。
 * 口径与老项目逐字对齐，别顺手"优化"：标准号/物料名的归一化决定去重命中与否。
 */

/** 标准号：忽略大小写与全部空白（"Q/DGS B 208-2026" ≡ "q/dgsb208-2026"）。 */
export function normNo(value: string | null | undefined): string {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "")
}

/** 物料名：忽略空白与全/半角括号，供同名补充合并用。 */
export function normMatName(value: string | null | undefined): string {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, "")
    .replace(/[（()）]/g, "")
    .toLowerCase()
}

/**
 * 大类：原文含「药芯焊丝」字样，或物料名带「(药)/（药）」后缀 ⇒ 药芯焊丝；
 * 其余一律焊条（老项目 classifyCategory，2026-09-22 老板约定）。
 *
 * ⛔ sourceText 只接受标准原文（标准号/适用范围/备注），禁止传模型自报的
 * `category` 或前端表单分类 —— 否则规则会自证模型误判（如硫酸被判药芯焊丝）。
 */
export function classifyCategory(
  materialName: string,
  sourceText = ""
): "焊条" | "药芯焊丝" {
  if (/药芯焊丝/.test(sourceText)) return "药芯焊丝"
  if (/[（(]\s*药\s*[)）]/.test(materialName)) return "药芯焊丝"
  return "焊条"
}

/** 分类一致性巡检的输入行（只取判定所需字段）。 */
export type CategoryAuditRow = {
  id: number
  materialName: string
  applicableScope: string
  category: string
}

/**
 * 只报「误判为药芯焊丝、但命名约定与适用范围均无依据」的记录。
 * 单向判定：不反向把原文含药芯焊丝却归焊条的历史记录算作异常，避免误伤。
 */
export function findCategoryMismatches(
  rows: readonly CategoryAuditRow[]
): Array<{ id: number; materialName: string; category: string; expected: string }> {
  const mismatches: Array<{
    id: number
    materialName: string
    category: string
    expected: string
  }> = []
  for (const row of rows) {
    const expected = classifyCategory(row.materialName, row.applicableScope)
    if (row.category === "药芯焊丝" && expected === "焊条") {
      mismatches.push({
        id: row.id,
        materialName: row.materialName,
        category: row.category,
        expected,
      })
    }
  }
  return mismatches
}

/** 库存品类 → 标准展示词（去「粉」），同老项目 INV_TO_STD_CAT。 */
const INV_TO_STD_CAT: Record<string, string> = {
  矿石粉: "矿石",
  铁合金粉: "铁合金",
  化工粉料: "化工原料",
  钛系列粉: "钛系列",
}

/** 关键词兜底顺序必须与老项目一致：先长词后短词，避免「钛铁矿」被「钛铁」抢走。 */
const CATEGORY_RULES: [string, string[]][] = [
  ["矿石粉", ["萤石", "铝矾土", "白刚玉", "白土", "白泥", "粘土", "菱苦土", "石墨", "大理石", "白云石", "云母", "石英", "锆英", "海泡石", "镁砂", "锰矿", "石灰", "滑石", "硅泥", "泥"]],
  ["铁合金粉", ["中碳锰铁", "高碳锰铁", "硅铁", "锰铁", "铬铁", "钛铁", "金属铬", "金属锰", "金属硅", "钼铁", "铌铁", "钒铁", "硼铁", "铝铁", "磷铁", "稀土", "还原铁粉", "雾化铁粉", "浓粉", "铁合金"]],
  ["钛系列粉", ["钛铁矿", "金红石", "钛渣", "钛"]],
  ["化工粉料", ["氧化镁", "沥青焦", "化工", "碳酸", "氯化", "硫酸", "硝酸", "淀粉", "糖", "甘油", "钾盐", "钠盐", "水玻璃", "竹粉", "木粉"]],
  ["干药粉", ["干药", "药粉", "FA"]],
  ["有色金属丝", ["镍基合金丝", "铜及铜合金", "铜合金线材", "焊丝"]],
  ["不锈钢丝", ["不锈钢丝"]],
  ["钢带", ["钢带"]],
  ["碳钢盘条", ["盘条"]],
]

function toStd(category: string) {
  return INV_TO_STD_CAT[category] ?? category
}

/**
 * 类别兜底：先用库存物料名匹配（精确 > 库存名包含 > 物料名包含且明显更长），
 * 再走关键词规则。inventoryRows 由调用方从 inventory_item(kind=raw) 取，避免本层查库。
 */
export function matchSubcategory(
  materialName: string,
  inventoryRows: { code: string; name: string; category: string }[] = []
): string {
  const m = normMatName(materialName)
  if (!m) return ""

  const normalized = inventoryRows
    .map((row) => ({ cat: row.category, n: normMatName(row.name) }))
    .filter((row) => row.n)
  const hit =
    normalized.find((row) => row.n === m) ??
    normalized.find((row) => row.n.includes(m)) ??
    normalized.find((row) => m.includes(row.n) && m.length >= row.n.length + 2)
  if (hit) return toStd(hit.cat)

  for (const [category, keywords] of CATEGORY_RULES) {
    if (keywords.some((keyword) => m.includes(keyword))) return toStd(category)
  }
  return ""
}

/** 日期归一：只认 YYYY-MM-DD 前缀，供冲突分档比较。 */
export function normStdDate(value: string | null | undefined): string {
  const text = String(value ?? "").trim().replace(/\//g, "-")
  const match = text.match(/(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (!match) return ""
  return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`
}

export type ConflictLevel = "newer" | "same" | "older" | "date_unknown"

/** 标准号冲突分档：两边都有日期就比大小，否则标 date_unknown 交人工确认。 */
export function conflictLevel(
  existingDate: string,
  newDate: string
): ConflictLevel {
  const oldD = normStdDate(existingDate)
  const newD = normStdDate(newDate)
  if (!oldD || !newD) return "date_unknown"
  if (newD > oldD) return "newer"
  if (newD === oldD) return "same"
  return "older"
}

/**
 * 同名物料补充合并：把新副本里原文没有的条目按行追加，不重复。
 * 老项目走 mergeSupplementTexts 做表格化，这里保留「去重重行 + 来源标记」的语义，
 * 不重写原文表格结构（那部分要靠视觉解析，新栈暂未接）。
 */
export function mergeSupplement(
  original: string,
  supplement: string,
  tag: string
): { merged: string; added: boolean } {
  const base = String(original ?? "").trim()
  const extra = String(supplement ?? "").trim()
  if (!extra) return { merged: base, added: false }

  const seen = new Set(
    base
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
  )
  const additions = extra
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !seen.has(line))
  if (!additions.length) return { merged: base, added: false }

  const mark = `【补充来源：${tag || "补充件"}｜${new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" })}】`
  const withMark = base.includes(mark) ? base : [base, mark].filter(Boolean).join("\n")
  return { merged: [...withMark.split("\n"), ...additions].join("\n"), added: true }
}
