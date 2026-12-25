/**
 * 标准文件识别解析器 —— 从老项目 lib/stdparse.js 视觉分支移植（纯函数，零 SQL）。
 *
 * 链路：视觉/文本模型返回原文 → extractJsonObject 取 JSON → parseVisionStandard
 * 归一为标准字段 → visionStructValid 硬校验 → finalizeStandardFields 组装最终字段
 * （含模板对齐 + 牌号提取）。展示/比对下游 chem/particle 仍是既有 DSL 文本口径。
 */

import { isTableCaption } from "@/lib/spec-dsl"
import { classifyCategory, normStdDate } from "@/lib/standards-upload"

/** 标准识别提示词（自老栈 lib/stdparse.js 逐字移植，含表格结构自检与分档多列约定）。 */
export const VISION_STANDARD_PROMPT = `你是原材料采购标准识别助手。请读取图片中的标准文件（四川大西洋《焊接材料用原材料》系列，如大理石、萤石、白刚玉、金属铬等），只输出一个 JSON 对象，不要有任何额外说明文字，也不要用代码块包裹（直接以 { 开头、} 结尾）。

JSON 字段定义如下，请严格按此结构输出：
{
  "standard_no": "标准号，如 Q/DGS B 201-2025；图中写为「编号 Q/DGS·B 201-2026」请归一为 Q/DGS B 201-2026；暂行技术条件类文件可能没有 Q/DGS 编号，其标准号即标题中的发文字号，如「技原（2026年）62号」请归一为「技原2026-62」；没有则空字符串",
  "material_name": "物料名称，照抄图片标题原文（含「(药)」等后缀，如 高碳铬铁(药)），如 大理石、萤石、白刚玉",
  "replaces": "被代替的标准号，没有则空字符串",
  "effective_date": "执行日期，格式 YYYY-MM-DD，没有则空字符串",
  "applicable_scope": "适用范围，如 本标准适用于电焊条涂料、焊剂用萤石，没有则空字符串",
  "color_impurity": "颜色及杂质控制要求，如 颜色应均匀，不应有泥土、木屑等杂质，没有则空字符串",
  "remark": "除上述已单列字段外的其他关键说明（如试验方法要点、验收要点），没有则空字符串",
  "mechanical": "力学性能（正文条款或表格均可），如 抗拉强度≥350MPa、伸长率≥15%；没有则空字符串",
  "other_indicators": "其它技术要求中的独立单项考核指标（非化学成分表、非颗粒度表），例如 失重率、水分、细度、盐酸不溶物、水溶物、密度、磁性物、烧失量、游离、挥发分、白度、吸水率、活性度等。每项用对象 {name, cond} 表示：name 为指标名，cond 为允差/要求条件原文（含比较符与单位，如 失重率对应 \"100℃×1h≤3%\"）。若整份标准无此类独立指标则给空数组 []；注意：已在 chem_composition / particle_size 表中列出的成分与粒度不要重复列入",
  "chem_composition": [
    {"grade":"牌号如 萤石 / 萤石（B） / 92萤石 / 大理石；若表格首列表头为空但每行有行标签（如「新要求」「原要求」），必须把行标签写入 grade，不得留空；仅当表格无牌号列且整份仅一个牌号即物料本身时可留空字符串","CaF2":"≥92.0","SiO2":"≤5.0","C":"≤0.10","S":"≤0.10","P":"≤0.06"}
  ],
  "particle_size": [
    {"grade":"牌号如 大理石(粗)；首列表头为空但有行标签（如「新要求」）时必须把行标签写入 grade，不得留空","-30目":"≥100","-40目":"≥70","-170目":"≤30"}
  ],
  "chem_tables": "仅当原件有多张化学成分表时填写：[{"title":"表1 常用不锈钢丝","rows":[{"grade":"牌号","C":"0.10","Cr":"8.5-10.0"}]}, ...]；每张表按原件表题独立列出自己的列，绝不可把不同表的列并成一张宽表；单表标准可省略此字段",
  "table_structure": "（自检用，可不填）简述化学成分表与颗粒度表的列数、表头从左到右各列含义、是否存在跨列合并、每行代表什么；用于你内部自检行列对齐。该字段不会被展示或入库，写单行简要说明即可"
}

要求：
- 数值原样照抄图片中的比较符（≥ ≤ < > 等）和数字，不要改写、不要推断、不要臆造图片中不存在的数据。
- 化学/颗粒度每个对象里，除 grade 外的键集合与顺序在所有行之间必须完全一致（即代表表头列从左到右）。
- 没有化学成分时 chem_composition 给空数组 []；没有颗粒度时 particle_size 给空数组 []。
- 每个对象的 grade 写在本行最前，数值之间用单个空格分隔。
- 表头中的星号、上标等验收标记（如 Cr*、Ti*）必须原样保留在列名中，不得省略；若正文写「带*符号的成分按照质保书验收」，星号不可丢。
- 单一物料不要拆成多行牌号。若某项指标按季节、月份或地区分档（例如 -200目 夏季≥90 / 冬季≥85，或 Cl- 泸州≤0.40 / 其它≤0.20），请用【多列】表示：列名加上分档说明（如 "-200目（1～8月）"、"-200目（冬季9～12月）"、"Cl-（泸州）"、"Cl-（其它）"），每个单元格只放一个纯数值或范围（如 ≥90、≤0.20），不要在同一单元格内用空格或斜杠塞入多个取值。
- 原件写「化学成分规定见表1、表2」等多张表时，必须分别写入 chem_tables 的独立分组，绝不可把不同表的列合并成一张宽表；chem_composition 仍照常给单表兼容数据。
- 输出 JSON 前，请先在内部逐表自检行列结构：确认每张表的「列数、表头（从左到右各列）、每行含义、是否存在跨列合并单元格」。若存在跨列合并（如某指标占两列），请拆成独立两列并分别命名（如 "CaF₂" 与 "CaF₂（其它）"），不要在一个单元格内塞两列。将自检要点写入 table_structure 字段。
- 若某单元格数值看不清或无法确认，请在数值前加 "?" 前缀（如 "?42.3"、"?≥92.0"），切勿臆造图片中不存在的数据；下游会据此自动标记人工复核。能确认的单元格绝不添加 "?"。
- 颗粒度"通过率"只写数值或百分比（如 "100%"），不要写"通过"等中文字样。`

/** 含空格的表格单元格加双引号（否则「模数 (M)」会被劈成两列）。 */
export function quoteSpecCell(v: unknown): string {
  const t = (v == null ? "" : String(v)).trim()
  if (!t) return ""
  return /\s/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t
}

/** quoteSpecCell 的逆操作（引号安全切分）。 */
export function splitSpecLine(line: unknown): string[] {
  const out: string[] = []
  const src = String(line == null ? "" : line)
  const re = /"((?:[^"]|"")*)"|(\S+)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    out.push(m[1] !== undefined ? m[1].replace(/""/g, '"') : m[2])
  }
  return out
}

/** 技原发文字号归一：「技原（2026 年）62 号」→「技原2026-62」。 */
function normJyNo(s: unknown): string {
  const m = String(s || "").match(/技原\s*[（(]?\s*(\d{4})\s*年?\s*[）)]?\s*(\d+)\s*号?/)
  return m ? "技原" + m[1] + "-" + m[2] : ""
}

/** 从 VLM/LLM 返回文本里稳健取出第一个完整 JSON 对象（容忍 ```json 包裹或前后杂文）。 */
export function extractJsonObject(text: string): Record<string, unknown> | null {
  const t = String(text || "")
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim()
  let depth = 0
  let start = -1
  let end = -1
  let inString = false
  let escaped = false
  // 花括号只在字符串外计数：remark / table_structure 里出现 "}" 时不再提前截断。
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (inString) {
      if (escaped) escaped = false
      else if (c === "\\") escaped = true
      else if (c === '"') inString = false
      continue
    }
    if (c === '"') {
      inString = true
    } else if (c === "{") {
      if (depth === 0) start = i
      depth++
    } else if (c === "}") {
      depth--
      if (depth === 0) {
        end = i
        break
      }
    }
  }
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(t.slice(start, end + 1)) as Record<string, unknown>
    } catch {
      /* 落到整串直解 */
    }
  }
  try {
    return JSON.parse(t) as Record<string, unknown>
  } catch {
    return null
  }
}

/**
 * JSON 对象数组（除 grade 外的键为列）→ 「表N%（独立一行）\n<列头>（独立一行）\n<行>」DSL。
 * 列数不一致 → 返回空串，交由硬校验门拦截。空格写 — 占位（2026-11-10 口径）。
 */
export function buildTableFromJson(arr: unknown, caption: string): string {
  if (!Array.isArray(arr) || !arr.length) return ""
  const first = arr[0] as Record<string, unknown>
  const headerKeys = Object.keys(first).filter((k) => k !== "grade")
  for (const row of arr) {
    const ks = Object.keys(row as object).filter((k) => k !== "grade")
    // 列数相同但列名不同 → 按位置映射会静默错列，必须整表拒绝。
    if (ks.length !== headerKeys.length || ks.some((k) => !headerKeys.includes(k))) return ""
  }
  const lines = [caption + "%", headerKeys.map((k) => quoteSpecCell(k)).filter(Boolean).join(" ")]
  for (const row of arr) {
    const rec = row as Record<string, unknown>
    const grade = (rec.grade != null ? String(rec.grade) : "").trim()
    // 模型常把「无要求」写成连续 --，归一成全角破折号 —（与全库口径一致）
    const vals = headerKeys.map((k) => {
      const v = (rec[k] != null ? String(rec[k]).trim().replace(/--/g, "—") : "")
      return v || "—"
    })
    lines.push((grade ? quoteSpecCell(grade) + " " : "") + vals.map((v) => quoteSpecCell(v)).join(" "))
  }
  return lines.join("\n")
}

/** 多表化学成分 DSL：按原件表题分别生成表块，各表保留自己的列集合。 */
export function buildMultiTableDsl(groups: unknown): string {
  if (!Array.isArray(groups)) return ""
  const parts: string[] = []
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i] as Record<string, unknown>
    const title = String(g?.title || "")
      .trim()
      .replace(/^表\s*\d+\s*/, "")
      .replace(/\s*[％%]\s*$/, "")
    const rows = Array.isArray(g?.rows) ? g.rows : []
    const dsl = buildTableFromJson(rows, title ? `表${i + 1} ${title} ` : `表${i + 1}`)
    if (!dsl) return ""
    parts.push(dsl)
  }
  return parts.join("\n")
}

/**
 * 牌号提取：从 化学成分/颗粒度 表 DSL 的数据行（含比较符的行）首列提取牌号列表。
 * 单牌号标准（数据行行首即物料名本身）不当牌号；纯数值/区间不是牌号。
 */
export function extractGrades(tblText: string | undefined, matName: string): string {
  const out: string[] = []
  if (!tblText) return ""
  const normName = (s: unknown) =>
    String(s == null ? "" : s).trim().replace(/\s+/g, "").replace(/[（）()]/g, "").toLowerCase()
  const mn = matName ? normName(matName) : ""
  for (const ln of String(tblText).split("\n")) {
    // 占位破折号 / 连续 -- 归一为空格（识别常把空值写成 — 或 --，会被贪心吞入牌号）
    let lt = ln.trim().replace(/[—–―−‐]/g, " ").replace(/--/g, " ")
    // 引号化后的牌号行（如 "72 硅铁" 72.0-80.0 …）行首是引号，先剥掉再匹配
    if (lt.startsWith('"')) lt = lt.replace(/"/g, "")
    if (!/[≥≤＜＞<>]/.test(lt)) continue
    const m = lt.match(/^([\u4e00-\u9fa5A-Za-z0-9（）()．.\- ]+?)\s+[≥≤＜＞<>0-9]/)
    if (!m) continue
    // 归一识别在中文/牌号与括号间误加的空格（大理石 (粗) → 大理石(粗)），以及数字与中文间误加的空格（72 硅铁 → 72硅铁）
    const nm = m[1]
      .trim()
      .replace(/(\d)\s+(?=[\u4e00-\u9fa5])/g, "$1")
      .replace(/([\u4e00-\u9fa5])\s+(?=\d)/g, "$1")
      .replace(/([\u4e00-\u9fa5A-Za-z0-9])\s+([（(])/g, "$1$2")
      .replace(/([）)])\s+([\u4e00-\u9fa5A-Za-z0-9])/g, "$1$2")
    if (!nm || nm.length > 12 || /目|mesh|mm/.test(nm) || out.includes(nm)) continue
    if (mn && normName(nm) === mn) continue
    if (/^[\d.\-+～~（）()]+$/.test(nm)) continue
    out.push(nm)
  }
  return out.join("、")
}

export type VisionFields = {
  standard_no: string
  material_name: string
  category: string
  replaces: string
  effective_date: string
  applicable_scope: string
  remark: string
  mechanical?: string
  chem_composition: string
  particle_size: string
  tolerance: string
  other_indicators: string
}

/** 视觉/文本模型结构化 JSON → 标准字段对象（chem/particle 落库为既有 DSL 文本）。 */
export function parseVisionStandard(text: string): VisionFields | null {
  const j = extractJsonObject(text)
  if (!j || typeof j !== "object") return null
  const chemArr = Array.isArray(j.chem_composition) ? j.chem_composition : []
  const particleArr = Array.isArray(j.particle_size) ? j.particle_size : []
  const chemTablesRaw = Array.isArray(j.chem_tables) && j.chem_tables.length > 1 ? j.chem_tables : null
  const multiChem = chemTablesRaw ? buildMultiTableDsl(chemTablesRaw) : ""
  // 列数一致性硬校验：有数据行但建表失败（列数不一致）→ 结构无效，拒绝入库，避免静默错数据
  if (chemTablesRaw && !multiChem) return null
  if (!multiChem && chemArr.length && !buildTableFromJson(chemArr, "表1")) return null
  if (particleArr.length && !buildTableFromJson(particleArr, "表2")) return null
  const applicable_scope = (j.applicable_scope || "").toString().trim()
  const note = (j.remark || "").toString().trim()
  // 大类恒由原文确定性派生，绝不采信模型自报的 j.category（避免循环自证）
  const category = classifyCategory(
    (j.material_name || "").toString().trim(),
    `${applicable_scope} ${note}`
  )
  // 其它独立考核指标：模型结构化输出 [{name, cond}]，存 JSON 数组字符串
  let other_indicators = ""
  const oiArr = Array.isArray(j.other_indicators) ? j.other_indicators : []
  if (oiArr.length) {
    const cleaned = oiArr
      .map((x) => ({
        name: String((x as Record<string, unknown>)?.name || "").trim(),
        cond: String((x as Record<string, unknown>)?.cond || "").trim(),
      }))
      .filter((x) => x.name && x.cond)
    if (cleaned.length) other_indicators = JSON.stringify(cleaned)
  }
  // 技原发文字号兜底：模型按原样返回 → 归一；完全没给时从原始返回全文找
  let standard_no = (j.standard_no || "").toString().trim()
  standard_no = normJyNo(standard_no) || standard_no
  if (!standard_no) standard_no = normJyNo(text) || ""
  // 执行日期兼容「2026年1月1日」写法（老栈 normStdDate 支持，这里先归一再走同款校验）
  const effectiveRaw = (j.effective_date || "").toString().trim()
  const effectiveNorm = effectiveRaw.replace(/年|月/g, "-").replace(/日$/, "")
  return {
    standard_no,
    material_name: (j.material_name || "").toString().trim(),
    category,
    replaces: (j.replaces || "").toString().trim(),
    effective_date: normStdDate(effectiveNorm) || "",
    applicable_scope,
    remark: note,
    chem_composition: multiChem || buildTableFromJson(chemArr, "表1"),
    particle_size: buildTableFromJson(particleArr, "表2"),
    tolerance: (j.color_impurity || "").toString().trim(),
    mechanical: (j.mechanical || "").toString().trim(),
    other_indicators,
  }
}

/**
 * 视觉结果结构校验：至少识别到物料名/标准号之一，且至少有一张表含数据行（含比较符）。
 * 无成分/颗粒度表，但 remark 含有效技术内容（尺寸/理化类标准）→ 放行。
 */
export function visionStructValid(vf: VisionFields | null): boolean {
  if (!vf) return false
  if (!vf.material_name && !vf.standard_no) return false
  const chem = vf.chem_composition || ""
  const particle = vf.particle_size || ""
  // 成分表有数据行：含比较符(≥≤)，或含「牌号/物料 数值」行（焊接用钢盘条等单值/范围型表示法）
  const hasChem =
    !!chem && (/([≥≤＜＞<>])/.test(chem) || /\n[A-Za-z\u4e00-\u9fa5][\w\u4e00-\u9fa5（）()\-]*\s+[\d.]/.test(chem))
  const hasParticle = !!particle && /[≥≤＜＞<>]/.test(particle)
  if (hasParticle && !/目|mesh|mm/i.test(particle)) return false // 颗粒度表必须含目数档位
  if (hasChem || hasParticle) return true
  const remark = vf.remark || ""
  if (remark.length > 30 && /(本标准规定|本标准适用|技术要求|规定见表|适用于)/.test(remark)) return true
  return false
}

/** 提示词要求不确定单元格加 "?" 前缀；此处兑现「下游自动标记人工复核」的承诺。 */
export const REVIEW_NOTE = "【待人工复核：识别结果含 ? 标记的不确定数值】"

export function hasUncertainCells(fields: {
  chem_composition?: string
  particle_size?: string
}): boolean {
  const re = /(?:^|\s)\?[≥≤＜＞<>0-9]/
  return [fields.chem_composition || "", fields.particle_size || ""].some((text) =>
    String(text)
      .split("\n")
      .some((line) => re.test(line))
  )
}

/** 由解析结果组装最终 fields（与老栈历史识别路径收口一致），含模板对齐。 */
export function finalizeStandardFields(vf: VisionFields): Record<string, string> {
  const grade = extractGrades(vf.particle_size || vf.chem_composition, vf.material_name) || ""
  const fields: Record<string, string> = {
    standard_no: vf.standard_no || "",
    material_name: vf.material_name || "",
    grade,
    // 与 parseVisionStandard 同源：只按物料名约定与原文派生，忽略 vf.category
    category: classifyCategory(
      vf.material_name || "",
      `${vf.applicable_scope || ""} ${vf.remark || ""}`
    ),
    chem_composition: vf.chem_composition || "",
    particle_size: vf.particle_size || "",
    mechanical: vf.mechanical || "",
    tolerance: vf.tolerance || "",
    dimension: "",
    effective_date: vf.effective_date || "",
    replaces: vf.replaces || "",
    remark: vf.remark || "",
    applicable_scope: vf.applicable_scope || "",
    other_indicators: vf.other_indicators || "",
    subcategory: "", // 留空：上传入库时按物料名自动匹配（matchSubcategory）
  }
  applyTemplateAlignment(fields)
  if (hasUncertainCells(fields) && !fields.remark.includes(REVIEW_NOTE)) {
    fields.remark = [fields.remark.trim(), REVIEW_NOTE].filter(Boolean).join("\n")
  }
  return fields
}

// ============ 标准模板库驱动的列对齐（自老栈 lib/standards-align.js 移植） ============
// 模板库 = 参照（列名归一化 + 列序参考 + 缺失列补 —），文档本身永远是"列存在性 + 数值"的唯一真相来源。
// 换版新增的成分/粒度（文档有、模板无）→ 保留；换版删除的成分 → 补 —。

// 模板常量（lib/standards-templates.ts）：原 json 在 data/ 下，被 .gitignore 与
// .dockerignore 的 **/data 规则排除，CI 与生产镜像里都没有 → 模板对齐静默退化。
// 静态内容直接进 bundle，本地/CI/生产零差异。
import { STD_TEMPLATES } from "./standards-templates"

// 列名 → 归一化 key（中文列名/含"目"的列保持原样）；识别常把 Al₂O₃ 下标 ₂ 认成 Unicode，先转普通数字
const SUB_DIGITS: Record<string, string> = {
  "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4",
  "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9",
}
function deSub(s: string): string {
  return String(s).replace(/[₀₁₂₃₄₅₆₇₈₉]/g, (m) => SUB_DIGITS[m])
}
function colKey(t: string): string {
  if (!t) return ""
  if (t.includes("目")) return t.replace(/\s+/g, "")
  if (/[一-鿿]/.test(t)) return t
  // 带 * 等验收标记的列独立成键，避免被 COL_ALIAS 归一成无星号的普通列。
  if (t.includes("*")) return deSub(String(t)).replace(/\s+/g, "")
  return deSub(String(t)).toLowerCase().replace(/[^a-z0-9]/g, "")
}

// 列名变体 → 规范名（模板库自动建 + 常见误识别补充）；未知列名原样返回（保留新增成分）
const COL_ALIAS: Record<string, string> = {}
for (const k of Object.keys(STD_TEMPLATES)) {
  for (const c of [...(STD_TEMPLATES[k].chem_cols || []), ...(STD_TEMPLATES[k].particle_cols || [])]) {
    COL_ALIAS[colKey(c)] = c
  }
}
Object.assign(COL_ALIAS, {
  cacos: "CaCO3", caoc3: "CaCO3", ca003: "CaCO3", caco: "CaCO3", cao3: "CaCO3",
  sio2: "SiO2", si02: "SiO2", sio: "SiO2",
  caf2: "CaF2", "ca f2": "CaF2", caf: "CaF2",
  al2o3: "Al2O3", al203: "Al2O3", a1203: "Al2O3",
  fe2o3: "Fe2O3", fe203: "Fe2O3", feo3: "Fe2O3", fe3o4: "Fe3O4",
  mgo: "MgO", mno: "MnO", mno2: "MnO2",
  cao: "CaO", na2o: "Na2O", na20: "Na2O", k2o: "K2O", k20: "K2O", h2o: "H2O",
  tio2: "TiO2", ti02: "TiO2", sno2: "SnO2", sno: "SnO2", li2co3: "Li2CO3", li2c03: "Li2CO3",
  reo: "REO", ceo2: "CeO2", ceo: "CeO2", zro2: "ZrO2", cr2o3: "Cr2O3", nio: "NiO",
  p2o5: "P2O5", b2o3: "B2O3", wo3: "WO3", nb2o5: "Nb2O5", v2o5: "V2O5",
  s: "S", p: "P", c: "C", si: "Si", al: "Al", fe: "Fe",
  mn: "Mn", cr: "Cr", ni: "Ni", ti: "Ti", cu: "Cu", mo: "Mo", v: "V", nb: "Nb",
  w: "W", co: "Co", mg: "Mg", ca: "Ca", ba: "Ba", li: "Li", k: "K", na: "Na",
  zn: "Zn", pb: "Pb", sn: "Sn", sb: "Sb", bi: "Bi", as: "As", cd: "Cd",
  hf: "Hf", ta: "Ta", zr: "Zr", la: "La", ce: "Ce", nd: "Nd", y: "Y", sc: "Sc",
})
function normalizeCol(t: string): string {
  if (t.includes("*")) return deSub(t).replace(/\s+/g, "")
  const k = colKey(t)
  return COL_ALIAS[k] || t
}

/** 标准号 → 模板 key（材料族 B 编号；忽略换版后缀 A/B，同材料各版本共用一套结构）。 */
function stdKey(no: string): string | null {
  if (!no) return null
  const m = String(no).match(/B\s*(\d+)/i)
  return m ? "B" + m[1] : null
}

/** 对齐一个纯表块（首行=表头，其余=数据行）。 */
function alignTableBlock(lines: string[], templateCols: string[] | undefined): string {
  let headerRaw = splitSpecLine(lines[0])
  // 合并把「-30目」拆成「-30」+「目」的独立「目」列（颗粒度表头典型退化）
  const merged: string[] = []
  for (const h of headerRaw) {
    const prev = merged[merged.length - 1]
    if (h === "目" && prev && /^-\d/.test(prev) && !/目$/.test(prev)) {
      merged[merged.length - 1] = prev + "目"
      continue
    }
    if (h === "目" && prev && /目$/.test(prev)) continue
    merged.push(h)
  }
  headerRaw = merged
  const headerKeys = headerRaw.map(colKey)
  const dataLines = lines.slice(1)
  let orderKeys: string[]
  if (templateCols && templateCols.length) {
    const tplKeys = templateCols.map(colKey)
    // 模板只定已知列的列序与补位；文档独有列（换版新增粒度档/成分）一律保留，
    // 否则像 B201-2025B 的 -60目/-270目 这类真实指标会被静默丢弃。
    const extraKeys = headerKeys.filter((k) => !tplKeys.includes(k))
    orderKeys = [...tplKeys, ...extraKeys]
  } else {
    orderKeys = headerKeys
  }
  const keyToDisp: Record<string, string> = {}
  headerRaw.forEach((h, i) => {
    keyToDisp[headerKeys[i]] = normalizeCol(h)
  })
  if (templateCols) templateCols.forEach((c) => (keyToDisp[colKey(c)] = normalizeCol(c)))
  const out = [orderKeys.map((k) => quoteSpecCell(keyToDisp[k] || k)).join(" ")]
  // 数据行首 token 是牌号还是数值？单牌号标准的数据行直接以数值开头，硬当牌号会整行左移
  const isValTok = (t: string) =>
    /^[≥≤＜＞<>—–]/.test(t) || /^[-+]?\d[\d.]*([±~～\-–]\d[\d.]*)?\s*(mm|μm|um|%|％)?$/.test(t)
  for (const dl of dataLines) {
    const parts = splitSpecLine(dl)
    const hasGrade = parts.length > 1 && !isValTok(parts[0])
    const grade = hasGrade ? parts[0] : ""
    const vals = hasGrade ? parts.slice(1) : parts
    const map: Record<string, string> = {}
    headerKeys.forEach((k, i) => {
      map[k] = vals[i] !== undefined ? vals[i] : "—"
    })
    const newVals = orderKeys.map((k) => (map[k] !== undefined ? map[k] : "—"))
    out.push((grade ? quoteSpecCell(grade) + " " : "") + newVals.map((v) => quoteSpecCell(v)).join(" "))
  }
  return out.join("\n")
}

/** 对齐单张表（chem 或 particle）文本到模板。 */
function alignStandardTable(text: string, templateCols: string[] | undefined): string {
  if (!text) return text
  // 粒度档 "-30 目" 常被拆成两个 token，先合并为 "-30目"
  text = String(text).replace(/(-\d+)\s+目/g, "$1目")
  const lines = text.split("\n").map((s) => s.trim()).filter(Boolean)
  if (!lines.length) return text
  const captions = lines.flatMap((line, i) => (isTableCaption(line) ? [i] : []))
  if (captions.length > 1) {
    return captions
      .map((pos, i) =>
        alignStandardTable(lines.slice(pos, captions[i + 1] ?? lines.length).join("\n"), templateCols)
      )
      .join("\n")
  }
  let capIdx = -1
  for (let i = 0; i < lines.length; i++) {
    if (/^表\s*\d+\s*[％%]/.test(lines[i])) {
      capIdx = i
      break
    }
  }
  if (capIdx < 0) {
    // 无表记：首行若不是数据行则当作纯表块对齐，否则原样返回避免破坏
    if (!/[≥≤＜＞<>]/.test(lines[0]) && lines.length >= 2) return alignTableBlock(lines, templateCols)
    return text
  }
  const preamble = lines.slice(0, capIdx + 1)
  const block = lines.slice(capIdx + 1)
  if (!block.length) return text
  return [...preamble, ...alignTableBlock(block, templateCols).split("\n")].join("\n")
}

/** 对 extract 产出的 fields 做模板对齐（chem/particle 各自独立）。 */
function applyTemplateAlignment(fields: Record<string, string>): Record<string, string> {
  const tpl = stdKey(fields.standard_no)
  const t = tpl ? STD_TEMPLATES[tpl] : null
  // 多表化学成分各有独立列集合，单表模板对齐会强行补「—」占位列，故跳过
  const chemCaptions = fields.chem_composition.split("\n").filter(isTableCaption)
  fields.chem_composition =
    chemCaptions.length > 1
      ? fields.chem_composition
      : alignStandardTable(fields.chem_composition, t?.chem_cols)
  fields.particle_size = alignStandardTable(fields.particle_size, t?.particle_cols)
  return fields
}
