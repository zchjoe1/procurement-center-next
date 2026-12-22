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
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import {
  useTable,
  type PaginationState,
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { TooltipProvider } from "@/components/ui/tooltip"
import { IconPlaceholder } from "./icon-placeholder"

import {
  getLedgerSearchBlob,
  type LedgerModel,
  type LedgerRow,
} from "./data"
import { createLedgerColumns } from "./ledger-columns"
import { StandardUploader, type StandardUploaderHandle } from "./standard-uploader"
import { StockDetailSheet } from "./stock-detail-sheet"

const ALL = "all"

/** 直接下拉筛选（分类/类别/状态共用同一外观）。 */
function FilterSelect({
  value,
  onChange,
  options,
  width,
  label,
}: {
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
  width: string
  label: string
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next ?? ALL)} items={options}>
      <SelectTrigger className={width} aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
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
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
  })

  const hasActiveFilters =
    search.trim().length > 0 ||
    categoryFilter !== ALL ||
    subcategoryFilter !== ALL ||
    statusFilter !== ALL

  const handleClearFilters = useCallback(() => {
    setSearch("")
    setCategoryFilter(ALL)
    setSubcategoryFilter(ALL)
    setStatusFilter(ALL)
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
        <Frame className="w-full" dense spacing="sm">
          <FrameHeader>
            <div className="flex min-w-0 flex-col gap-px">
              <FrameTitle>标准清单</FrameTitle>
            </div>
          </FrameHeader>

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

                <FilterSelect
                  value={categoryFilter}
                  onChange={setCategoryFilter}
                  options={model.categoryOptions}
                  width="w-[140px]"
                  label="按分类筛选"
                />

                <FilterSelect
                  value={subcategoryFilter}
                  onChange={setSubcategoryFilter}
                  options={model.subcategoryOptions}
                  width="w-[140px]"
                  label="按类别筛选"
                />

                <FilterSelect
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={model.statusOptions}
                  width="w-[130px]"
                  label="按状态筛选"
                />

                {hasActiveFilters ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground"
                    onClick={handleClearFilters}
                  >
                    清空筛选
                  </Button>
                ) : null}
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

            <p className="text-muted-foreground px-(--frame-panel-header-px) pt-2 text-xs sm:hidden">
              左右滑动查看全部列
            </p>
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
