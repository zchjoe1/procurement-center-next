export interface DataGridI18nLabels {
  /* The column header menu. */
  sortAscending: string
  sortDescending: string
  pinColumnStart: string
  pinColumnEnd: string
  moveColumnStart: string
  moveColumnEnd: string
  columnsMenu: string
  unpinColumn: (title: string) => string
  toggleColumns: string
  /* Row and cell affordances. */
  rowCreate: string
  pinRow: string
  unpinRow: string
  selectRow: string
  selectAll: string
  expandRow: string
  collapseRow: string
  dragToReorder: string
  dragToReorderRow: string
  reorderingUnavailable: string
  /* Grid states. */
  loading: string
  empty: string
  allRowsLoaded: string
  /* Pagination. */
  rowsPerPage: string
  paginationInfo: (info: { from: number; to: number; count: number }) => string
  previousPage: string
  nextPage: string
  goToPage: (page: number) => string
  paginationEllipsis: string
  /* The faceted column filter. */
  filterSelectedCount: (count: number) => string
  filterNoResults: string
  filterClear: string
}

export interface DataGridI18nConfig {
  labels: DataGridI18nLabels
}

export type DataGridI18nOverrides = {
  labels?: Partial<DataGridI18nLabels>
}

const DEFAULT_DATA_GRID_LABELS: DataGridI18nLabels = {
  sortAscending: "升序",
  sortDescending: "降序",
  pinColumnStart: "固定到左侧",
  pinColumnEnd: "固定到右侧",
  moveColumnStart: "移到最左",
  moveColumnEnd: "移到最右",
  columnsMenu: "列",
  unpinColumn: (title) => `取消固定「${title}」列`,
  toggleColumns: "切换列",
  rowCreate: "新增行",
  pinRow: "固定行",
  unpinRow: "取消固定行",
  selectRow: "选择该行",
  selectAll: "选择本页全部",
  expandRow: "展开行",
  collapseRow: "折叠行",
  dragToReorder: "拖动排序",
  dragToReorderRow: "拖动调整行顺序",
  reorderingUnavailable: "当前无法调整顺序",
  loading: "加载中…",
  empty: "暂无数据",
  allRowsLoaded: "已加载全部记录",
  rowsPerPage: "每页行数",
  paginationInfo: ({ from, to, count }) =>
    `第 ${from}-${to} 条，共 ${count} 条`,
  previousPage: "上一页",
  nextPage: "下一页",
  goToPage: (page) => `第 ${page} 页`,
  paginationEllipsis: "...",
  filterSelectedCount: (count) => `已选 ${count} 项`,
  filterNoResults: "无结果",
  filterClear: "清空筛选",
}

const DEFAULT_DATA_GRID_I18N: DataGridI18nConfig = Object.freeze({
  labels: Object.freeze(DEFAULT_DATA_GRID_LABELS),
})

/**
 * A shallow merge per section, deliberately: a deep merge would leak a
 * default back into a function-valued label the consumer replaced. With no
 * overrides the frozen default is returned as-is, so the merge is free to
 * run on every render without producing a new identity.
 */
export function mergeDataGridI18n(
  overrides?: DataGridI18nOverrides
): DataGridI18nConfig {
  if (!overrides?.labels) return DEFAULT_DATA_GRID_I18N
  return {
    labels: { ...DEFAULT_DATA_GRID_LABELS, ...overrides.labels },
  }
}
