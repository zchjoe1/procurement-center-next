import { prisma } from "./db"
import { designatedLabelOf } from "./supplier-designation"

/**
 * 供应商地理分布：地址 → 省级行政区解析 + 按省聚合。
 *
 * 规则从设计稿的 parse.mjs 搬过来（2026-12-07）：
 *   1. 地址含省/直辖市/自治区名 → 取该省（explicit）
 *   2. 否则按地名判省（city）：地级市 / 明确县级市 / 知名区县
 *   3. 判不了的不猜（unknown）：留空、不进地图
 *   4. 地址为空的（empty）单独计数，不进地图
 *
 * ⛔ 数据诚实：分母用「已定位」家数，不用供应商总数；0 家省份是真实的 0。
 * ⛔ 只读 supplier 表；不按公司名猜地址、不做地理编码、不插值。
 * ⛔ 定点判定统一用 supplier.status === "已定点"，与档案/考察/API 一致；
 *   designated 是老系统第二字段，不作为独立口径。
 */

/** 省级关键词（含简称），按长度降序，避免「河北」被「河」之类误中。 */
const PROV: readonly (readonly [string, string])[] = [
  ["新疆维吾尔", "新疆"], ["新疆", "新疆"], ["广西壮族", "广西"], ["广西", "广西"],
  ["宁夏回族", "宁夏"], ["宁夏", "宁夏"], ["内蒙古", "内蒙古"],
  ["西藏", "西藏"], ["香港", "香港"], ["澳门", "澳门"],
  ["北京", "北京"], ["上海", "上海"], ["天津", "天津"], ["重庆", "重庆"],
  ["河北", "河北"], ["山西", "山西"], ["辽宁", "辽宁"], ["吉林", "吉林"], ["黑龙江", "黑龙江"],
  ["江苏", "江苏"], ["浙江", "浙江"], ["安徽", "安徽"], ["福建", "福建"], ["江西", "江西"],
  ["山东", "山东"], ["河南", "河南"], ["湖北", "湖北"], ["湖南", "湖南"], ["广东", "广东"],
  ["海南", "海南"], ["四川", "四川"], ["贵州", "贵州"], ["云南", "云南"], ["陕西", "陕西"],
  ["甘肃", "甘肃"], ["青海", "青海"], ["台湾", "台湾"],
] as const

/** 无省名时按地名判省：只收能确定的。 */
const CITY: readonly (readonly [string, string])[] = [
  ["武汉", "湖北"], ["成都市", "四川"], ["成都", "四川"], ["自贡", "四川"], ["绵阳", "四川"],
  ["内江", "四川"], ["乐山", "四川"], ["峨眉", "四川"], ["江油", "四川"], ["南充", "四川"],
  ["蓬安", "四川"], ["威远", "四川"], ["龙泉驿", "四川"], ["青羊", "四川"], ["金牛", "四川"],
  ["成华", "四川"], ["大安", "四川"], ["自流井", "四川"], ["贡井", "四川"], ["五通桥", "四川"],
  ["常州", "江苏"], ["兴化", "江苏"], ["兴华", "江苏"], ["戴南", "江苏"], ["无锡", "江苏"],
  ["宜兴", "江苏"], ["丹阳", "江苏"], ["镇江", "江苏"], ["丹徒", "江苏"], ["海门", "江苏"],
  ["启东", "江苏"], ["南通", "江苏"], ["海安", "江苏"], ["惠山", "江苏"], ["泰州", "江苏"],
  ["巩义", "河南"], ["郑州", "河南"], ["荥阳", "河南"], ["上街", "河南"], ["金水", "河南"],
  ["防城港", "广西"], ["邢台", "河北"], ["霸州", "河北"], ["灵寿", "河北"], ["曹妃甸", "河北"],
  ["武安", "河北"], ["邯郸", "河北"], ["唐山", "河北"], ["廊坊", "河北"], ["石家庄", "河北"],
  ["锦州", "辽宁"], ["义县", "辽宁"], ["凌海", "辽宁"], ["大石桥", "辽宁"], ["营口", "辽宁"],
  ["沈阳", "辽宁"], ["古塔", "辽宁"], ["太和区", "辽宁"], ["和平区", "辽宁"],
  ["昆明", "云南"], ["雷州", "广东"], ["遂溪", "广东"], ["湛江", "广东"], ["醴陵", "湖南"],
  ["邵武", "福建"], ["北湖", "湖南"], ["郴州", "湖南"], ["茶陵", "湖南"], ["衡山", "湖南"],
  ["湘乡", "湖南"], ["临湘", "湖南"], ["湘临", "湖南"], ["东安", "湖南"], ["株洲", "湖南"],
  ["荷塘", "湖南"], ["湘潭", "湖南"], ["岳阳", "湖南"],
  ["太原", "山西"], ["西安", "陕西"], ["咸阳", "陕西"], ["渭城", "陕西"],
  ["滕州", "山东"], ["武城", "山东"], ["德州", "山东"], ["济南", "山东"], ["钢城区", "山东"],
  ["温州", "浙江"], ["海盐", "浙江"], ["嘉善", "浙江"], ["嘉兴", "浙江"], ["磐安", "浙江"],
  ["龙泉", "浙江"], ["丽水", "浙江"], ["金华", "浙江"], ["洞头", "浙江"],
  ["岳西", "安徽"], ["安庆", "安徽"], ["赣州", "江西"], ["莲花", "江西"], ["德安", "江西"], ["九江", "江西"],
  ["萍乡", "江西"], ["宜春", "江西"], ["石嘴山", "宁夏"], ["金川", "甘肃"], ["嘉峪关", "甘肃"],
  ["阿克苏", "新疆"], ["阿拉尔", "新疆"], ["乌鲁木齐", "新疆"], ["白云区", "贵州"], ["贵阳", "贵州"],
  ["宁河", "天津"], ["河西区", "天津"], ["小店", "山西"],
] as const

export type ResolveHow = "explicit" | "city" | "unknown" | "empty"

/** 省名后必须跟的行政区后缀：防止「北京路」「上海街」这类路名把省份劫走。 */
const PROV_SUFFIX = /^(?:省|市|自治区|壮族|回族|维吾尔|特别行政区|）|\))/

/**
 * 地址 → 省。判不出返回 null（不猜）。
 *
 * explicit 的判定不是「整串包含省名」——那样「甘肃省金昌市金川区北京路」
 * 会先命中「北京」被算成北京（2026-12-20 实测 2 家金川误挂北京）。
 * 规则：省名出现在地址开头，或省名后紧跟省/市/自治区/特别行政区后缀；
 * 多个候选取位置最靠前的。
 */
export function resolveProvince(address: string | null | undefined): { prov: string | null; how: ResolveHow } {
  const a = String(address ?? "").replace(/\s+/g, "")
  if (!a) return { prov: null, how: "empty" }
  let best: { index: number; prov: string } | null = null
  for (const [k, v] of PROV) {
    let from = 0
    while (true) {
      const i = a.indexOf(k, from)
      if (i < 0) break
      if (i === 0 || PROV_SUFFIX.test(a.slice(i + k.length))) {
        if (!best || i < best.index) best = { index: i, prov: v }
        break
      }
      from = i + 1
    }
  }
  if (best) return { prov: best.prov, how: "explicit" }
  for (const [k, v] of CITY) if (a.includes(k)) return { prov: v, how: "city" }
  return { prov: null, how: "unknown" }
}

export interface SupplierGeoRow {
  id: number
  name: string
  address: string
  category: string
  designated: string
  materials: string
  contact: string
  phone: string
  prov: string | null
  how: ResolveHow
}

export interface ProvinceAgg {
  /** 省级行政区名（已去后缀，如「四川」） */
  name: string
  /** 家数 */
  n: number
  a: number
  b: number
  c: number
  /** 未分级 */
  na: number
  /** 其中定点 */
  designated: number
  /** 地址里能识别出的城市个数 */
  cities: number
  /** 该省供应商（已按 A/B/C/未分级 排序，供下钻） */
  suppliers: SupplierGeoRow[]
}

export interface SupplierGeoData {
  total: number
  /** 有地址且能解析出省的家数（地图分母） */
  located: number
  /** 地址为空 */
  empty: number
  /** 有地址但判不出省（不猜） */
  unknown: number
  /** 覆盖的省级行政区数（只数 >0 的） */
  provinceCount: number
  designated: number
  byHow: Record<ResolveHow, number>
  byCategory: Record<string, number>
  /** 按家数降序，只含有供应商的省 */
  provinces: ProvinceAgg[]
  /** 前 6 省 */
  top: ProvinceAgg[]
  /** 有地址但判不出省的明细（诚实展示用） */
  unresolved: { id: number; name: string; address: string }[]
}

/** 地址里最后一个城市/县/区名（去掉「市/县/区」后计城市数）。 */
function cityOf(address: string): string | null {
  const all = address.match(/[\u4e00-\u9fa5]{2,6}(?:市|县|区)/g)
  const last = all?.pop()
  return last ? last.replace(/[市县区]$/, "") : null
}

const CATEGORY_ORDER: Record<string, number> = { A: 0, B: 1, C: 2 }

/** 从库读 supplier 并聚合。页面与测试都走这里，避免口径分叉。 */
export async function getSupplierGeo(): Promise<SupplierGeoData> {
  const rows = await prisma.supplier.findMany({
    orderBy: [{ id: "asc" }],
    select: {
      id: true,
      name: true,
      address: true,
      category: true,
      status: true,
      materials: true,
      contact: true,
      phone: true,
    },
  })

  const parsed: SupplierGeoRow[] = rows.map((row) => {
    const address = row.address ?? ""
    const { prov, how } = resolveProvince(address)
    return {
      id: row.id,
      name: row.name,
      address,
      category: row.category,
      // 定点唯一口径 status === "已定点"；designated 是老系统第二字段，不单独判定。
      designated: designatedLabelOf(row.status),
      materials: row.materials,
      contact: row.contact,
      phone: row.phone,
      prov,
      how,
    }
  })

  const byHow: Record<ResolveHow, number> = { explicit: 0, city: 0, unknown: 0, empty: 0 }
  const byCategory: Record<string, number> = {}
  for (const item of parsed) {
    byHow[item.how]++
    const key = item.category || "未分级"
    byCategory[key] = (byCategory[key] ?? 0) + 1
  }

  const map = new Map<string, ProvinceAgg>()
  for (const item of parsed) {
    if (!item.prov) continue
    let agg = map.get(item.prov)
    if (!agg) {
      agg = { name: item.prov, n: 0, a: 0, b: 0, c: 0, na: 0, designated: 0, cities: 0, suppliers: [] }
      map.set(item.prov, agg)
    }
    agg.n++
    if (item.category === "A") agg.a++
    else if (item.category === "B") agg.b++
    else if (item.category === "C") agg.c++
    else agg.na++
    if (item.designated === "定点") agg.designated++
    agg.suppliers.push(item)
  }

  const provinces = [...map.values()]
  for (const agg of provinces) {
    const cities = new Set<string>()
    for (const item of agg.suppliers) {
      const city = cityOf(item.address)
      if (city) cities.add(city)
    }
    agg.cities = cities.size
    agg.suppliers.sort(
      (x, y) =>
        (CATEGORY_ORDER[x.category] ?? 3) - (CATEGORY_ORDER[y.category] ?? 3) ||
        x.name.localeCompare(y.name, "zh-CN")
    )
  }
  provinces.sort((x, y) => y.n - x.n || x.name.localeCompare(y.name, "zh-CN"))

  const located = provinces.reduce((sum, agg) => sum + agg.n, 0)

  return {
    total: parsed.length,
    located,
    empty: byHow.empty,
    unknown: byHow.unknown,
    provinceCount: provinces.length,
    designated: parsed.filter((item) => item.designated === "定点").length,
    byHow,
    byCategory,
    provinces,
    top: provinces.slice(0, 6),
    unresolved: parsed
      .filter((item) => !item.prov && item.address.trim())
      .map((item) => ({ id: item.id, name: item.name, address: item.address })),
  }
}
