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
import { IconTile } from "@/components/reui/icon-tile"
import {
  useTable,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table"
import { BookOpen, LayoutGrid, List, UploadIcon } from "lucide-react"

import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useIsMobile } from "@/hooks/use-mobile"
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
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
      <SelectTrigger
        className={`${width} max-md:w-auto max-md:min-w-0 max-md:px-1`}
        aria-label={label}
      >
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

/**
 * 标准卡片：与供应商管理卡片同构（头部标识 + 浅灰双列面板 + 底部键值），
 * 手机单列、桌面三列，供「列表 / 卡片」切换复用。
 */
function StandardCards({
  rows,
  onOpen,
}: {
  rows: LedgerRow[]
  onOpen: (id: string) => void
}) {
  return (
    <div className="grid grid-cols-1 gap-2.5 py-2.5 lg:grid-cols-3 lg:gap-3 lg:p-3">
      {rows.map((row) => (
        <button
          key={row.id}
          type="button"
          onClick={() => onOpen(row.id)}
          className="group flex w-full flex-col gap-2.5 rounded-xl bg-card p-3 text-left ring-1 ring-foreground/10 transition-colors hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <div className="flex min-w-0 items-start gap-2.5">
            <span
              aria-hidden="true"
              className="flex size-7 flex-none items-center justify-center rounded-md border border-border bg-muted text-muted-foreground"
            >
              <IconPlaceholder
                lucide="FileTextIcon"
                tabler="IconFileText"
                hugeicons="File02Icon"
                phosphor="FileTextIcon"
                remixicon="RiFileTextLine"
                className="size-4"
              />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="min-w-0 truncate text-sm leading-5 font-semibold text-foreground">
                {row.name}
              </span>
              <span className="min-w-0 truncate font-mono text-xs leading-4 text-muted-foreground">
                {row.sku}
              </span>
            </div>
            <Badge
              variant={row.status === "active" ? "success-outline" : "warning-outline"}
              className="shrink-0"
            >
              {row.status === "active" ? "生效中" : "已废止"}
            </Badge>
          </div>

          <div className="grid min-w-0 grid-cols-2 gap-2 rounded-lg bg-muted/40 px-3 py-2.5">
            <div className="min-w-0">
              <div className="truncate text-sm leading-[18px] font-semibold text-foreground">
                {row.category || "—"}
              </div>
              <div className="text-xs leading-4 text-muted-foreground">分类</div>
            </div>
            <div className="min-w-0 border-l border-border pl-3.5">
              <div className="truncate text-sm leading-[18px] font-semibold text-foreground">
                {row.subcategory || "—"}
              </div>
              <div className="text-xs leading-4 text-muted-foreground">类别</div>
            </div>
          </div>

          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs leading-4 text-muted-foreground">
            <span className="min-w-0 truncate">
              登记牌号 <b className="font-medium text-foreground">{row.grade || "—"}</b>
            </span>
            <span className="shrink-0">
              生效日期 <b className="font-medium text-foreground tabular-nums">{row.effectiveDate || "—"}</b>
            </span>
            <span className="shrink-0">
              更新日期 <b className="font-medium text-foreground tabular-nums">{row.updatedAt || "—"}</b>
            </span>
          </div>
        </button>
      ))}
    </div>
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
  const searchRef = useRef<HTMLInputElement>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState("")
  const showSearch = searchOpen || search.length > 0
  const [categoryFilter, setCategoryFilter] = useState(ALL)
  const [subcategoryFilter, setSubcategoryFilter] = useState(ALL)
  const [sorting, setSorting] = useState<SortingState>([])
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 8,
  })
  const [detailRow, setDetailRow] = useState<LedgerRow | null>(null)
  // 同供应商页：默认按宽度（≥1024 列表/表格，<1024 卡片），手动切过后以手动为准。
  const isNarrow = useIsMobile(1024)
  const [manualView, setManualView] = useState<"list" | "cards" | null>(null)
  const viewMode = manualView ?? (isNarrow ? "cards" : "list")
  const showCards = viewMode === "cards"

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return model.rows.filter((row) => {
      if (categoryFilter !== ALL && row.category !== categoryFilter) return false
      if (subcategoryFilter !== ALL && row.subcategory !== subcategoryFilter)
        return false
      if (query && !getLedgerSearchBlob(row).includes(query)) return false
      return true
    })
  }, [model.rows, search, categoryFilter, subcategoryFilter])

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
    subcategoryFilter !== ALL

  const handleClearFilters = useCallback(() => {
    setSearch("")
    setCategoryFilter(ALL)
    setSubcategoryFilter(ALL)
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
          <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <IconTile size="sm" aria-hidden="true">
                <BookOpen />
              </IconTile>
              <div className="flex min-w-0 flex-col gap-px">
                <FrameTitle>标准清单</FrameTitle>
              </div>
            </div>
            {/* 视图切换固定在标题栏最右，同供应商页，列表/卡片两态位置不跳。 */}
            <ToggleGroup
              multiple={false}
              value={[viewMode]}
              onValueChange={(value: string[]) => {
                const next = value[0]
                if (next === "list" || next === "cards") setManualView(next)
              }}
              variant="outline"
              size="lg"
              spacing={0}
              aria-label="切换视图"
            >
              <ToggleGroupItem
                value="list"
                aria-label="列表视图"
                title="列表视图"
              >
                <List aria-hidden="true" />
                <span className="whitespace-nowrap">列表</span>
              </ToggleGroupItem>
              <ToggleGroupItem
                value="cards"
                aria-label="卡片视图"
                title="卡片视图"
              >
                <LayoutGrid aria-hidden="true" />
                <span className="whitespace-nowrap">卡片</span>
              </ToggleGroupItem>
            </ToggleGroup>
          </FrameHeader>

          <FramePanel className="p-0 shadow-none!">
            {/* Toolbar：手机/平板照库存页一行 28px 控件；桌面保持原布局。 */}
            <div className="flex flex-wrap items-center gap-1.5 px-(--frame-panel-header-px) py-(--frame-panel-header-py) md:justify-between md:gap-2">
              <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
                <InputGroup
                  className={`h-7 w-full max-md:order-last md:order-first md:w-[220px] ${
                    showSearch ? "" : "max-md:hidden"
                  }`}
                  onBlur={(event) => {
                    // 空搜索框失焦后折回图标按钮，同库存页。
                    if (
                      search.length === 0 &&
                      !event.currentTarget.contains(event.relatedTarget)
                    )
                      setSearchOpen(false)
                  }}
                >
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
                    ref={searchRef}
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

                {showSearch ? null : (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="搜索标准"
                    className="md:hidden"
                    onClick={() => {
                      setSearchOpen(true)
                      requestAnimationFrame(() => searchRef.current?.focus())
                    }}
                  >
                    <IconPlaceholder
                      lucide="SearchIcon"
                      tabler="IconSearch"
                      hugeicons="Search01Icon"
                      phosphor="MagnifyingGlassIcon"
                      remixicon="RiSearchLine"
                      aria-hidden="true"
                    />
                  </Button>
                )}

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

                {/* 老项目右上角那个按钮的位置：手机收成图标，桌面显示文字。 */}
                {canUpload ? (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          type="button"
                          aria-label="上传标准"
                          className="max-md:size-7 max-md:p-0 md:ms-auto"
                          onClick={() => uploaderRef.current?.open()}
                        >
                          <UploadIcon aria-hidden="true" />
                          <span className="max-md:hidden">上传标准</span>
                        </Button>
                      }
                    />
                    <TooltipContent>上传标准</TooltipContent>
                  </Tooltip>
                ) : null}
              </div>
            </div>

            <Separator />

            {showCards ? (
              table.getRowModel().rows.length ? (
                <StandardCards
                  rows={table.getRowModel().rows.map((row) => row.original)}
                  onOpen={(id) => router.push(`/ledger/standards/${id}`)}
                />
              ) : (
                <div className="text-muted-foreground flex min-h-40 items-center justify-center px-3 py-6 text-sm">
                  没有符合条件的标准。请清空筛选或换个关键词。
                </div>
              )
            ) : (
              <DataGridScrollArea>
                <DataGridTable />
              </DataGridScrollArea>
            )}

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
