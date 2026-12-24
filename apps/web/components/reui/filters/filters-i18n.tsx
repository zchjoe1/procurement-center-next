import type {
  FilterDraftStep,
  FilterIssue,
  FilterIssueReason,
  FilterLabels,
} from "@/components/reui/filters/filters-types"

/**
 * The shipped English copy. `stepAnnouncement` (consumer-composed create
 * wizard) and `showRecords` (a consumer's own panel heading) are unread by the
 * shipped chrome and kept on purpose; do not prune them as dead keys.
 */
export const DEFAULT_FILTER_LABELS: FilterLabels = {
  addFilter: "添加筛选",
  advancedFilter: "高级筛选",
  showRecords: "在当前视图中显示记录",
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
  // Destination FIRST after the verb: it is the half a plain reorder cannot
  // say and the half the user cannot see once the row has stopped moving.
  // Position stays last, so this still ends on the "of N" a reorder ends on.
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
  // The word first: it is what the control SAYS and what a truncated pill
  // stops showing. The action follows, so the name still names an action.
  combinatorLabel: (word) => `${word}，更改组合方式`,
  duplicate: "复制条件",
  negate: "取反",
  convertToAdvanced: "高级编辑",
  remove: "删除",
  chipMenu: (fieldLabel) => `${fieldLabel} 筛选选项`,
  filtersLabel: "筛选条件",
  filterLabel: (condition) => condition,
  readOnly: "只读：无法修改这些筛选条件。",
  pathSeparator: " > ",
  valuePlaceholder: "输入内容…",
  selectPlaceholder: "请选择…",
  noValue: "无值",
  selectCondition: "选择条件",
  incomplete: "条件不完整",
  branchAffordance: "打开列表",
  exclusiveHint: "不能与其他选项同时选择",
  exclusiveAnnouncement: (label, cleared) =>
    cleared === 1
      ? `已选择 ${label}，并清除了其他 1 项选择`
      : `已选择 ${label}，并清除了其他 ${cleared} 项选择`,
  itemCount: (count) => `${count} 项`,
  fieldsLabel: "字段",
  resultsAnnouncement: (count) =>
    count === 1 ? "1 个结果" : `${count} 个结果`,
  actionsLabel: "操作",
  stepAnnouncement: (step, label) => {
    if (step === "field") return `选择字段：${label}`
    if (step === "operator") return `为 ${label} 选择条件`
    return `为 ${label} 输入值`
  },
  countAnnouncement: (count) =>
    count === 1 ? "已应用 1 条筛选" : `已应用 ${count} 条筛选`,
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
  // "Row", not "condition": an empty GROUP is counted here too and a group is
  // not a condition. Rule and group divs alike carry `data-slot="filter-row"`.
  issueSummary: (count) =>
    count === 1 ? "1 行需要处理" : `${count} 行需要处理`,
}

/**
 * Shallow merge over the defaults, like the cascader's. A deep merge would leak
 * the default back into a replaced function-valued label for the arguments the
 * consumer did not think about.
 */
export function resolveFilterLabels(
  labels?: Partial<FilterLabels>
): FilterLabels {
  if (!labels) return DEFAULT_FILTER_LABELS
  return { ...DEFAULT_FILTER_LABELS, ...labels }
}

/**
 * The sentence for one issue. Takes the ISSUE, not just the reason: a field's
 * `validate` supplies its own words, so `custom` has nothing to look up.
 */
export function filterIssueLabel(
  issue: Pick<FilterIssue, "reason" | "message"> | FilterIssueReason,
  labels: FilterLabels
): string {
  const reason = typeof issue === "string" ? issue : issue.reason
  if (typeof issue !== "string" && issue.message) return issue.message
  if (reason === "missing-operator") return labels.issueOperator
  if (reason === "incomplete-range") return labels.issueRange
  if (reason === "reversed-range") return labels.issueRangeOrder
  if (reason === "empty-group") return labels.issueEmptyGroup
  return labels.issueValue
}

/** The search placeholder for a step's panel. */
export function stepPlaceholder(
  step: FilterDraftStep,
  labels: FilterLabels
): string {
  if (step === "field") return labels.searchFields
  if (step === "operator") return labels.searchOperators
  return labels.searchOptions
}
