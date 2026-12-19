import type { DataGridI18nOverrides } from "@/components/reui/data-grid/data-grid-i18n"

/** 供应商页表格的读屏/辅助文案；台账页不传，保持 DataGrid 默认值。 */
export const SUPPLIER_DATA_GRID_I18N: DataGridI18nOverrides = {
  labels: {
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
    paginationEllipsis: "…",
    filterSelectedCount: (count) => `已选 ${count} 项`,
    filterNoResults: "无结果",
    filterClear: "清空筛选",
  },
}
