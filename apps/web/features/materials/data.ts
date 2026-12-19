// 静态原型假数据。材料名/分类取自真实材料库存页，数量为演示值。
// 字段与 GET /api/raw-materials 的 rows 对齐，日后接真数据只需换数据源。

import { gapOf, gradeOf } from "./rules"
import type { Material } from "./types"

interface Seed {
  code: string
  name: string
  category: string
  qty: number
  normal: number
  safety: number
  eoq: number
}

const SEEDS: Seed[] = [
  { code: "18010000000374", name: "2402酚醛树脂/重庆/热塑性", category: "化工粉料", qty: 0.02, normal: 0.02, safety: 0, eoq: 0 },
  { code: "18010000000521", name: "铝矾土 80", category: "耐火材料", qty: 12.5, normal: 12.5, safety: 30, eoq: 10 },
  { code: "18010000000688", name: "金属铬", category: "铁合金", qty: 0, normal: 0, safety: 15, eoq: 5 },
  { code: "18010000000713", name: "萤石 97", category: "矿产品", qty: 42.8, normal: 42.8, safety: 50, eoq: 20 },
  { code: "18010000000842", name: "中碳锰铁", category: "铁合金", qty: 88.6, normal: 88.6, safety: 80, eoq: 25 },
  { code: "18010000000917", name: "盘条 H08A", category: "碳钢盘条", qty: 520.4, normal: 520.4, safety: 400, eoq: 100 },
  { code: "18010000001003", name: "高碳铬铁", category: "铁合金", qty: 18.2, normal: 18.2, safety: 20, eoq: 10 },
  { code: "18010000001156", name: "石英砂", category: "耐火材料", qty: 165.3, normal: 165.3, safety: 120, eoq: 50 },
  { code: "18010000001290", name: "低硅铁", category: "铁合金", qty: 6.4, normal: 6.4, safety: 12, eoq: 5 },
  { code: "18010000001338", name: "纯碱", category: "化工粉料", qty: 33.7, normal: 33.7, safety: 25, eoq: 10 },
  { code: "18010000001482", name: "钢带 65Mn", category: "钢带", qty: 210.9, normal: 210.9, safety: 180, eoq: 50 },
  { code: "18010000001564", name: "稀土镁硅铁", category: "铁合金", qty: 9.8, normal: 9.8, safety: 15, eoq: 5 },
  { code: "18010000001607", name: "铝矾土 68", category: "耐火材料", qty: 76.5, normal: 76.5, safety: 60, eoq: 20 },
  { code: "18010000001733", name: "钛铁", category: "铁合金", qty: 0, normal: 0, safety: 8, eoq: 2 },
  { code: "18010000001891", name: "硼铁", category: "铁合金", qty: 4.5, normal: 4.5, safety: 10, eoq: 2 },
  { code: "18010000001945", name: "石墨电极", category: "碳素制品", qty: 28.0, normal: 28.0, safety: 20, eoq: 5 },
  { code: "18010000002018", name: "硅锰合金", category: "铁合金", qty: 142.6, normal: 142.6, safety: 100, eoq: 30 },
  { code: "18010000002177", name: "重晶石", category: "矿产品", qty: 55.2, normal: 55.2, safety: 70, eoq: 20 },
  { code: "18010000002260", name: "焊条 J507", category: "焊材", qty: 380.0, normal: 380.0, safety: 300, eoq: 100 },
  { code: "18010000002314", name: "药芯焊丝", category: "焊材", qty: 22.8, normal: 22.8, safety: 30, eoq: 10 },
  { code: "18010000002468", name: "高锰酸钾", category: "化工粉料", qty: 3.2, normal: 3.2, safety: 5, eoq: 2 },
  { code: "18010000002591", name: "刚玉砂", category: "耐火材料", qty: 96.4, normal: 96.4, safety: 80, eoq: 25 },
  { code: "18010000002635", name: "钼铁", category: "铁合金", qty: 11.0, normal: 11.0, safety: 14, eoq: 5 },
  { code: "18010000002780", name: "钒铁", category: "铁合金", qty: 0.5, normal: 0.5, safety: 6, eoq: 2 },
  { code: "18010000002844", name: "生石灰", category: "耐火材料", qty: 305.7, normal: 305.7, safety: 250, eoq: 80 },
  { code: "18010000002902", name: "白云石", category: "耐火材料", qty: 64.1, normal: 64.1, safety: 50, eoq: 20 },
  { code: "18010000003019", name: "镍板", category: "有色金属", qty: 7.8, normal: 7.8, safety: 12, eoq: 3 },
  { code: "18010000003153", name: "电解铜", category: "有色金属", qty: 45.5, normal: 45.5, safety: 40, eoq: 10 },
  { code: "18010000003207", name: "锌锭", category: "有色金属", qty: 2.1, normal: 2.1, safety: 8, eoq: 3 },
  { code: "18010000003371", name: "锡锭", category: "有色金属", qty: 0, normal: 0, safety: 4, eoq: 1 },
]

export const MATERIALS: Material[] = SEEDS.map((s, i) => ({
  id: i + 1,
  material_code: s.code,
  material_name: s.name,
  category: s.category,
  qty: s.qty,
  qty_normal: s.normal,
  safety_stock: s.safety,
  eoq: s.eoq,
  gap: gapOf(s.normal, s.safety),
  status: gradeOf(s.qty, s.safety),
}))

/** 分类选项，带数量，对齐后端 categories 响应。 */
export const CATEGORIES = [...new Set(SEEDS.map((s) => s.category))]
  .sort((a, b) => a.localeCompare(b, "zh-CN"))
  .map((name) => ({
    code: name,
    name,
    count: SEEDS.filter((s) => s.category === name).length,
  }))
