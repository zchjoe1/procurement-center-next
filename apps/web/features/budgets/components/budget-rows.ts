import {
  actualOf,
  budgetOf,
  driverOf,
  figuresOf,
  forecastOf,
  overUnderOf,
  type Driver,
  type Figures,
} from "./budget-math"
import {
  VENDOR_IDS,
  VENDORS,
  WORKSTREAM_IDS,
  WORKSTREAMS,
  type Line,
  type VendorId,
  type WorkstreamId,
} from "./data"
import { type InvFields } from "./inventory-lines-stub"

/** What the lines fold under. */
export type GroupBy = "workstream" | "vendor"

export interface GridRow {
  id: string
  kind: "group" | "line"
  label: string
  /** The workstream a workstream row stands for. */
  workstream?: WorkstreamId
  /** The vendor a vendor row stands for, shown by its mark. */
  vendorId?: VendorId
  /** The line a line row shows. */
  line?: Line
  /** Lines in a group row. */
  count: number
  figures: Figures
  overUnder: number
  driver: Driver | null
  subRows?: GridRow[]
  /** 库存假数据的影子字段：group 与 line 行都挂，cell 统一读它。 */
  inv?: InvFields
}

export const groupRowId = (by: GroupBy, id: string) => `${by}-${id}`

const lineRow = (line: Line): GridRow => ({
  id: line.id,
  kind: "line",
  label: line.name,
  line,
  count: 1,
  figures: {
    budget: budgetOf(line),
    actual: actualOf(line),
    forecast: forecastOf(line),
  },
  overUnder: overUnderOf(line),
  driver: driverOf(line),
  ...("inv" in line ? { inv: (line as Line & { inv: InvFields }).inv } : {}),
})

const groupRow = (
  id: string,
  label: string,
  members: Line[],
  key: { workstream?: WorkstreamId; vendorId?: VendorId }
): GridRow => {
  const figures = figuresOf(members)
  return {
    id,
    kind: "group",
    label,
    ...key,
    count: members.length,
    figures,
    overUnder: figures.budget - figures.forecast,
    driver: null,
    subRows: members.map(lineRow),
  }
}

/** Workstreams in delivery order, or vendors with the biggest forecast
 *  first; a group with no lines in view steps out.
 *
 *  2026-11-28：库存假数据（带 inv.category）按中文分类分组，替代英文的
 *  Workstream/Vendor —— 只换组名，分组图元/展开行为不变。 */
export function buildRows(lines: Line[], by: GroupBy): GridRow[] {
  // 库存假数据：平铺不折叠。默认顺序即种子顺序，具体排序交给表头
  // 的上下箭头（TanStack 的 sorting state），不在构造时自行排序。
  const invLines = lines.filter((line) => "inv" in line)
  if (invLines.length > 0) {
    return invLines.map(lineRow)
  }
  if (by === "workstream")
    return WORKSTREAM_IDS.flatMap((id) => {
      const members = lines.filter((line) => line.workstream === id)
      return members.length === 0
        ? []
        : [
            groupRow(groupRowId(by, id), WORKSTREAMS[id].label, members, {
              workstream: id,
            }),
          ]
    })
  return VENDOR_IDS.flatMap((id) => {
    const members = lines.filter((line) => line.vendorId === id)
    return members.length === 0
      ? []
      : [
          groupRow(groupRowId(by, id), VENDORS[id].name, members, {
            vendorId: id,
          }),
        ]
  }).sort((a, b) => b.figures.forecast - a.figures.forecast)
}
