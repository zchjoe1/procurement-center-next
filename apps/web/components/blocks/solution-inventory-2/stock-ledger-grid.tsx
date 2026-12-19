"use client"

import { useCallback, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  DataGrid,
  dataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import {
  Frame,
  FrameFooter,
  FramePanel,
} from "@/components/reui/frame"
import {
  useTable,
  type PaginationState,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table"
import { UploadIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Separator } from "@/components/ui/separator"
import { Filters } from "@/components/reui/filters/filters"
import {
  createFilterQuery,
  createFilterRule,
  flattenFilterConditions,
} from "@/components/reui/filters/filters-query"
import type { FilterField, FilterQuery } from "@/components/reui/filters/filters-types"
import { TooltipProvider } from "@/components/ui/tooltip"
import { IconPlaceholder } from "./icon-placeholder"

import {
  getLedgerSearchBlob,
  type LedgerModel,
  type LedgerRow,
} from "./data"
import { createLedgerColumns } from "./ledger-columns"
import { LedgerSelectionBar } from "./ledger-selection-bar"
import { StandardUploader, type StandardUploaderHandle } from "./standard-uploader"
import { StockDetailSheet } from "./stock-detail-sheet"

const ALL = "all"

/** 清单 CSV：只导出当前筛选结果（或所选行），数据全部来自真标准行。 */
function exportCsv(rows: LedgerRow[]) {
  const cell = (value: string | number) => {
    const text = String(value ?? "")
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }
  const header = ["材料名称", "标准编号", "分类", "类别", "登记牌号", "生效日期", "更新日期", "状态", "可比对"]
  const body = rows.map((r) =>
    [
      r.name,
      r.sku,
      r.category,
      r.subcategory,
      r.grade,
      r.effectiveDate,
      r.updatedAt,
      r.status === "active" ? "生效中" : "已废止",
      r.hasChem ? "是" : "否",
    ]
      .map(cell)
      .join(",")
  )
  const csv = [header.join(","), ...body].join("\r\n")
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }))
  const a = document.createElement("a")
  a.href = url
  a.download = `标准清单-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export function StockLedgerGrid({
  model,
  // 默认展示；后续权限分配接上后由上层传 false 隐藏。
  canUpload = true,
}: {
  model: LedgerModel
  canUpload?: boolean
}) {
  const router = useRouter()
  const uploaderRef = useRef<StandardUploaderHandle>(null)
  const [search, setSearch] = useState("")
  const [categoryFilter, setCategoryFilter] = useState(ALL)
  const [subcategoryFilter, setSubcategoryFilter] = useState(ALL)
  const [statusFilter, setStatusFilter] = useState(ALL)
  const [sorting, setSorting] = useState<SortingState>([])
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 8,
  })
  const [detailRow, setDetailRow] = useState<LedgerRow | null>(null)

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return model.rows.filter((row) => {
      if (categoryFilter !== ALL && row.category !== categoryFilter) return false
      if (subcategoryFilter !== ALL && row.subcategory !== subcategoryFilter)
        return false
      if (statusFilter !== ALL && row.status !== statusFilter) return false
      if (query && !getLedgerSearchBlob(row).includes(query)) return false
      return true
    })
  }, [model.rows, search, categoryFilter, subcategoryFilter, statusFilter])

  const handleView = useCallback((item: LedgerRow) => {
    setDetailRow(item)
  }, [])

  const columns = useMemo(
    () => createLedgerColumns({ onView: handleView }),
    [handleView]
  )

  const table = useTable({
    features: dataGridFeatures,
    data: filtered,
    columns,
    getRowId: (row) => row.id,
    state: { sorting, pagination, rowSelection },
    enableRowSelection: true,
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    onRowSelectionChange: setRowSelection,
  })

  const selectedRows = table
    .getSelectedRowModel()
    .rows.map((row) => row.original)
  const selectedCount = selectedRows.length

  const handleClearSelection = useCallback(() => {
    setRowSelection({})
  }, [])

  const handleExportSelected = useCallback(() => {
    if (selectedCount === 0) return
    exportCsv(selectedRows)
  }, [selectedRows, selectedCount])

  const filterFields = useMemo<FilterField[]>(
    () => [
      {
        id: "category",
        label: "分类",
        type: "select",
        options: model.categoryOptions.filter((option) => option.value !== ALL),
      },
      {
        id: "subcategory",
        label: "类别",
        type: "select",
        options: model.subcategoryOptions.filter((option) => option.value !== ALL),
      },
      {
        id: "status",
        label: "状态",
        type: "select",
        options: model.statusOptions.filter((option) => option.value !== ALL),
      },
    ],
    [model.categoryOptions, model.subcategoryOptions, model.statusOptions]
  )

  const filterQuery = useMemo<FilterQuery>(
    () =>
      createFilterQuery([
        ...(categoryFilter !== ALL
          ? [createFilterRule({ id: "category", path: ["category"], operator: "is", value: categoryFilter })]
          : []),
        ...(subcategoryFilter !== ALL
          ? [createFilterRule({ id: "subcategory", path: ["subcategory"], operator: "is", value: subcategoryFilter })]
          : []),
        ...(statusFilter !== ALL
          ? [createFilterRule({ id: "status", path: ["status"], operator: "is", value: statusFilter })]
          : []),
      ]),
    [categoryFilter, subcategoryFilter, statusFilter]
  )

  const handleFilterChange = useCallback((next: FilterQuery) => {
    const conditions = flattenFilterConditions(next)
    const pick = (field: string) => {
      const value = conditions.find((condition) => condition.field === field)?.values[0]
      return typeof value === "string" && value ? value : ALL
    }
    setCategoryFilter(pick("category"))
    setSubcategoryFilter(pick("subcategory"))
    setStatusFilter(pick("status"))
    if (conditions.length === 0) setSearch("")
  }, [])

  return (
    <TooltipProvider delay={200}>
      <DataGrid
        table={table}
        recordCount={filtered.length}
        emptyMessage="没有符合条件的标准。请清空筛选或换个关键词。"
        tableLayout={{ headerSticky: false, dense: false }}
        onRowClick={(row) => router.push(`/ledger/standards/${row.id}`)}
      >
        <Frame dense className="w-full">
          <FramePanel className="p-0 shadow-none!">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-(--frame-panel-header-px) py-(--frame-panel-header-py)">
              <div className="flex flex-wrap items-center gap-2 max-sm:contents">
                <InputGroup className="w-full min-w-52 sm:w-[220px]">
                  <InputGroupAddon align="inline-start">
                    <IconPlaceholder
                      lucide="SearchIcon"
                      tabler="IconSearch"
                      hugeicons="Search01Icon"
                      phosphor="MagnifyingGlassIcon"
                      remixicon="RiSearchLine"
                      className="text-muted-foreground size-4"
                      aria-hidden="true"
                    />
                  </InputGroupAddon>
                  <InputGroupInput
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="搜索材料 / 标准号..."
                    aria-label="搜索标准"
                  />
                  {search ? (
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        aria-label="清除搜索"
                        size="icon-xs"
                        onClick={() => setSearch("")}
                      >
                        <IconPlaceholder
                          lucide="XIcon"
                          tabler="IconX"
                          hugeicons="Cancel01Icon"
                          phosphor="XIcon"
                          remixicon="RiCloseLine"
                          aria-hidden="true"
                        />
                      </InputGroupButton>
                    </InputGroupAddon>
                  ) : null}
                </InputGroup>

                <Filters
                  fields={filterFields}
                  query={filterQuery}
                  onQueryChange={handleFilterChange}
                  variant="basic"
                  size="sm"
                  showClear
                  labels={{
                    addFilter: "添加筛选",
                    clearAll: "清除",
                    builderEmpty: "还没有筛选条件",
                    builderEmptyHint: "按分类、类别或状态缩小范围",
                    showRecords: "按以下条件筛选",
                  }}
                  operatorLabels={{ is: "等于", is_not: "不等于" }}
                />
              </div>

              {/* 老项目右上角那个按钮的位置：右侧留空给上传入口（权限后续由上层分配）。 */}
              {canUpload ? (
                <Button type="button" size="sm" onClick={() => uploaderRef.current?.open()}>
                  <UploadIcon aria-hidden="true" />
                  上传标准
                </Button>
              ) : null}
            </div>

            <Separator />

            {selectedCount > 0 ? (
              <>
                <LedgerSelectionBar
                  selectedCount={selectedCount}
                  onExport={handleExportSelected}
                  onClear={handleClearSelection}
                />
                <Separator />
              </>
            ) : null}

            <DataGridScrollArea>
              <DataGridTable />
            </DataGridScrollArea>

            <Separator />

            <FrameFooter>
              <DataGridPagination
                rowsPerPageLabel="每页"
                info="{from}–{to} / 共 {count} 条"
                previousPageLabel="上一页"
                nextPageLabel="下一页"
              />
            </FrameFooter>
          </FramePanel>
        </Frame>
      </DataGrid>

      <StockDetailSheet
        open={detailRow !== null}
        onOpenChange={(open) => {
          if (!open) setDetailRow(null)
        }}
        row={detailRow}
      />
      {canUpload ? <StandardUploader ref={uploaderRef} /> : null}
    </TooltipProvider>
  )
}
