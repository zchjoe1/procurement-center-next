// 供应商页专属筛选字段、中文文案与内置视图；台账页仍用 audit-filters 的模板内容。
import type {
  FilterField,
  FilterLabels,
} from "@/components/reui/filters/filters-types"
import type { FilterOperatorLabels } from "@/components/reui/filters/filters-operators"
import {
  createFilterQuery,
  createFilterRule,
} from "@/components/reui/filters/filters-query"

import { ALL_EVENTS_VIEW_ID } from "./audit-filters"
import type { SavedView } from "./data-types"
import type { ViewsMenuLabels } from "./views-menu"

/** 操作符中文名（供应商页专用；台账页保持模板英文）。 */
export const SUPPLIER_OPERATOR_LABELS: FilterOperatorLabels = {
  is: "是",
  is_not: "不是",
  is_any_of: "任一",
  is_none_of: "非任一",
  contains: "包含",
  not_contains: "不包含",
  starts_with: "开头是",
  ends_with: "结尾是",
  empty: "为空",
  not_empty: "不为空",
  eq: "等于",
  neq: "不等于",
  gt: "大于",
  gte: "大于等于",
  lt: "小于",
  lte: "小于等于",
  between: "介于",
  not_between: "不介于",
  has_any_of: "包含任一",
  has_all_of: "包含全部",
  has_none_of: "不包含任一",
}

/** 筛选器通用文案（字段选择、芯片菜单、取值占位等）。 */
export const SUPPLIER_FILTER_LABELS: Partial<FilterLabels> = {
  addFilter: "添加筛选",
  advancedFilter: "高级筛选",
  showRecords: "在当前视图中显示供应商",
  builderEmpty: "暂无筛选条件",
  builderEmptyHint: "添加筛选条件以缩小范围。",
  addCondition: "添加筛选",
  addConditionGroup: "添加分组",
  addToGroup: "添加筛选到此分组",
  removeGroup: "删除分组",
  wrapInGroup: "归为一组",
  ungroup: "取消分组",
  moveToTopLevel: "移到顶层",
  moveToGroup: (position) => `移入分组 ${position}`,
  reorder: "重新排序",
  reorderHint: "按住 Alt 加方向键上/下重新排序",
  groupAll: "以下条件全部满足…",
  groupAny: "以下条件任一满足…",
  groupPlaceholder: "拖动筛选到这里",
  rowLabel: (condition, depth) => `${condition}，第 ${depth} 层`,
  groupLabel: (description, depth) => `${description}，第 ${depth} 层`,
  groupAnnouncement: (added) => (added ? "已添加分组" : "已删除分组"),
  reorderAnnouncement: (label, position, total) =>
    `${label} 已移到第 ${position} 项（共 ${total} 项）`,
  moveAnnouncement: (label, destination, position, total) =>
    `${label} 已移入 ${destination} 的第 ${position} 项（共 ${total} 项）`,
  clearAll: "全部清空",
  groupMenu: "分组选项",
  searchFields: "搜索字段…",
  searchOperators: "搜索运算符…",
  searchOptions: "搜索选项…",
  back: "返回",
  clear: "清空",
  apply: "应用",
  discard: "放弃更改",
  empty: "无结果",
  loading: "加载中…",
  loadingMore: "加载更多…",
  loadMore: "加载更多",
  error: "加载失败",
  retry: "重试",
  where: "筛选条件",
  and: "且",
  or: "或",
  combinator: "更改组合方式",
  combinatorLabel: (word) => `${word}，更改组合方式`,
  duplicate: "复制条件",
  negate: "取反",
  convertToAdvanced: "高级编辑",
  remove: "删除",
  chipMenu: (fieldLabel) => `${fieldLabel} 筛选选项`,
  filtersLabel: "筛选条件",
  filterLabel: (condition) => condition,
  readOnly: "只读：无法修改这些筛选条件。",
  pathSeparator: " / ",
  valuePlaceholder: "输入内容…",
  selectPlaceholder: "请选择…",
  noValue: "无值",
  selectCondition: "选择条件",
  incomplete: "条件不完整",
  branchAffordance: "打开列表",
  exclusiveHint: "不能与其他选项同时选择",
  exclusiveAnnouncement: (label, cleared) =>
    `已选择 ${label}，并清除了其他 ${cleared} 项选择`,
  itemCount: (count) => `${count} 项`,
  fieldsLabel: "字段",
  resultsAnnouncement: (count) => `${count} 个结果`,
  actionsLabel: "操作",
  stepAnnouncement: (step, label) => {
    if (step === "field") return `选择字段：${label}`
    if (step === "operator") return `为 ${label} 选择条件`
    return `为 ${label} 输入值`
  },
  countAnnouncement: (count) => `已应用 ${count} 条筛选`,
  valueCount: (count) => `已选 ${count} 项`,
  valueDetail: (summary, values) => `${summary}：${values.join("、")}`,
  valueRange: (from, to) => `${from} 至 ${to}`,
  rangeFrom: (fieldLabel) => `${fieldLabel} 起`,
  rangeTo: (fieldLabel) => `${fieldLabel} 止`,
  rangeSeparator: "至",
  negated: (operatorLabel) => `非${operatorLabel}`,
  issueOperator: "请选择条件",
  issueValue: "请输入内容",
  issueRange: "请填写范围两端",
  issueRangeOrder: "范围终点早于起点",
  issueEmptyGroup: "此分组暂无筛选条件",
  issueSummary: (count) => `${count} 行需要处理`,
}

/** 供应商真实字段（与列表/卡片/徽章口径同源，读 event.supplier）。 */
export const SUPPLIER_FILTER_FIELDS: FilterField[] = [
  {
    id: "grade",
    label: "分级",
    type: "select",
    defaultOperator: "is",
    options: ["A级", "B级", "C级", "未分级"].map((value) => ({
      value,
      label: value,
    })),
    renderValue: ({ values }) => values.join("、") || "未选择",
    valueText: ({ values }) => values.join("、"),
  },
  {
    id: "designated",
    label: "定点",
    type: "select",
    defaultOperator: "is",
    options: ["已定点", "非定点"].map((value) => ({ value, label: value })),
    renderValue: ({ values }) => values.join("、") || "未选择",
    valueText: ({ values }) => values.join("、"),
  },
  {
    id: "certCount",
    label: "资质（张）",
    type: "number",
    placeholder: "输入张数",
  },
  {
    id: "visitCount",
    label: "考察（份）",
    type: "number",
    placeholder: "输入份数",
  },
  {
    id: "contact",
    label: "联系人",
    type: "text",
    placeholder: "输入联系人",
  },
  {
    id: "address",
    label: "地址",
    type: "text",
    placeholder: "输入地址",
  },
  {
    id: "materials",
    label: "供货物资",
    type: "text",
    placeholder: "输入物资",
  },
]

const supplierView = (
  id: string,
  name: string,
  rules: { field: string; operator: string; value?: unknown }[]
): SavedView => ({
  id,
  name,
  builtIn: true,
  query: createFilterQuery(
    rules.map((rule) =>
      createFilterRule({
        id: `${id}-${rule.field}`,
        path: [rule.field],
        operator: rule.operator,
        value: rule.value,
      })
    )
  ),
})

/** 供应商内置视图：全部 / 已定点 / 非定点 / 资料待完善（与顶部卡同口径）。 */
export const SUPPLIER_VIEWS: SavedView[] = [
  supplierView(ALL_EVENTS_VIEW_ID, "全部", []),
  supplierView("view-supplier-designated", "已定点", [
    { field: "designated", operator: "is", value: "已定点" },
  ]),
  supplierView("view-supplier-non-designated", "非定点", [
    { field: "designated", operator: "is", value: "非定点" },
  ]),
  supplierView("view-supplier-incomplete", "资料待完善", [
    { field: "grade", operator: "is", value: "未分级" },
    { field: "address", operator: "empty" },
    { field: "contact", operator: "empty" },
  ]),
]

/** 供应商页「全部」视图菜单中文文案（台账页继续用模板英文默认值）。 */
export const SUPPLIER_VIEWS_MENU_LABELS: Partial<ViewsMenuLabels> = {
  trigger: (name, edited) => `视图，${name}${edited ? "，已改动" : ""}`,
  edited: "已改动",
  savedViews: "保存的视图",
  manage: "管理",
  saveCurrent: "保存当前视图",
  reset: "重置视图",
  deleteView: "删除视图",
  deleteTitle: "删除视图？",
  deleteDescriptionBefore: "将删除「",
  deleteDescriptionAfter: "」及其筛选条件。",
  cancel: "取消",
  deleteConfirm: "删除视图",
  saveDialog: {
    title: "保存视图",
    description: "把当前筛选条件保存为一键可切换的视图。",
    nameLabel: "名称",
    placeholder: "例如：已定点有资质",
    cancel: "取消",
    save: "保存",
    nameRequired: "请输入视图名称。",
    nameTooLong: (max) => `名称不能超过 ${max} 个字符。`,
    nameTaken: "已有同名视图。",
  },
}
