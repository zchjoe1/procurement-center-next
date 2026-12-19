"use client"

import { useCallback, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  useTable,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table"
import { FunnelXIcon, SearchIcon } from "lucide-react"

import {
  DataGrid,
  dataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

import type { StandardRow } from "@/lib/standards-data"
import { createStandardColumns } from "./columns"

/**
 * 筛选下拉：版式取自 ReUI `solution-inventory-2`（Stock Ledger）的 FilterSelect，
 * 工具条下拉共用一套；这里用于标准库的分类/类别/更新时间，只换真数据。
 */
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
    <Select value={value} onValueChange={(next) => onChange(next ?? "all")} items={options}>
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

const ALL = "all"

/** 状态页签：已废止不再靠开关藏，而是显式列出来并带计数。 */
type StandardTab = "all" | "active" | "superseded"

const TABS: { value: StandardTab; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "active", label: "生效中" },
  { value: "superseded", label: "已废止" },
]

/** 更新时间分档：按自然日算，不依赖时区细节。 */
const UPDATED_OPTIONS = [
  { value: "d30", label: "近 30 天" },
  { value: "d90", label: "近 90 天" },
  { value: "older", label: "90 天以前" },
]

function updatedBucket(updatedAt: string, today = Date.now()) {
  const raw = String(updatedAt ?? "").slice(0, 10)
  if (!raw) return ""
  const at = new Date(`${raw}T00:00:00`).getTime()
  if (Number.isNaN(at)) return ""
  const days = Math.floor((today - at) / 86_400_000)
  if (days <= 30) return "d30"
  if (days <= 90) return "d90"
  return "older"
}

function searchBlob(row: StandardRow) {
  return [
    row.materialName,
    row.grade,
    row.standardNo,
    row.category,
    row.subcategory,
  ]
    .join(" ")
    .toLowerCase()
}

/**
 * 标准知识库清单。
 *
 * 筛选工具条版式取自 ReUI `solution-inventory-2`（Stock Ledger）：
 * 搜索框 + 分类/类别/更新时间三个常驻下拉 + 清除筛选；状态页签带计数。
 * 126 条一次全量给前端，检索/筛选/排序在本地即时做，数据涨到几千条再改服务端查询。
 */
export function StandardsGrid({ rows }: { rows: StandardRow[] }) {
  const router = useRouter()
  const [keyword, setKeyword] = useState("")
  const [categoryFilter, setCategoryFilter] = useState(ALL)
  const [subcatFilter, setSubcatFilter] = useState(ALL)
  const [updatedFilter, setUpdatedFilter] = useState(ALL)
  const [activeTab, setActiveTab] = useState<StandardTab>("all")
  const [sorting, setSorting] = useState<SortingState>([
    { id: "updatedAt", desc: true },
  ])
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })

  const resetPagination = useCallback(() => {
    setPagination((current) =>
      current.pageIndex === 0 ? current : { ...current, pageIndex: 0 }
    )
  }, [])

  const categoryOptions = useMemo(
    () => [
      { value: ALL, label: "全部分类" },
      ...[...new Set(rows.map((r) => r.category).filter(Boolean))]
        .sort()
        .map((value) => ({ value, label: value })),
    ],
    [rows]
  )
  const subcatOptions = useMemo(
    () => [
      { value: ALL, label: "全部类别" },
      ...[...new Set(rows.map((r) => r.subcategory).filter(Boolean))]
        .sort()
        .map((value) => ({ value, label: value })),
    ],
    [rows]
  )
  const updatedOptions = useMemo(
    () => [{ value: ALL, label: "全部更新时间" }, ...UPDATED_OPTIONS],
    []
  )

  /** 筛选 + 搜索 → 页签之前的口径，页签计数按它算。 */
  const filteredBase = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return rows.filter((row) => {
      if (categoryFilter !== ALL && row.category !== categoryFilter) return false
      if (subcatFilter !== ALL && row.subcategory !== subcatFilter) return false
      if (updatedFilter !== ALL && updatedBucket(row.updatedAt) !== updatedFilter)
        return false
      if (kw && !searchBlob(row).includes(kw)) return false
      return true
    })
  }, [rows, categoryFilter, subcatFilter, updatedFilter, keyword])

  const tabCounts = useMemo(
    () => ({
      all: filteredBase.length,
      active: filteredBase.filter((row) => row.status !== "superseded").length,
      superseded: filteredBase.filter((row) => row.status === "superseded")
        .length,
    }),
    [filteredBase]
  )

  const filtered = useMemo(
    () =>
      activeTab === "all"
        ? filteredBase
        : filteredBase.filter((row) =>
            activeTab === "superseded"
              ? row.status === "superseded"
              : row.status !== "superseded"
          ),
    [activeTab, filteredBase]
  )

  const columns = useMemo(() => createStandardColumns(), [])
  const table = useTable({
    features: dataGridFeatures,
    data: filtered,
    columns,
    getRowId: (row) => String(row.id),
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
  })

  const hasControls =
    keyword !== "" ||
    categoryFilter !== ALL ||
    subcatFilter !== ALL ||
    updatedFilter !== ALL

  const handleClear = useCallback(() => {
    setKeyword("")
    setCategoryFilter(ALL)
    setSubcatFilter(ALL)
    setUpdatedFilter(ALL)
    resetPagination()
  }, [resetPagination])

  return (
    <DataGrid
      table={table}
      recordCount={filtered.length}
      emptyMessage="没有匹配的标准，换个关键词或放宽筛选条件。"
      i18n={{
        labels: {
          rowsPerPage: "每页行数",
          paginationInfo: ({ from, to, count }) =>
            `${from} - ${to} / 共 ${count}`,
          previousPage: "上一页",
          nextPage: "下一页",
          goToPage: (page) => `第 ${page} 页`,
          paginationEllipsis: "…",
          sortAscending: "升序",
          sortDescending: "降序",
          loading: "加载中",
        },
      }}
      // 宽屏各列按定义宽度铺开；窄屏总宽超出容器时横向滚动，不做压缩 ——
      // 压缩会把「牌号」「标准编号」挤成互相叠字。
      tableLayout={{ width: "auto" }}
      onRowClick={(row) => router.push(`/ledger/standards/${row.id}`)}
    >
      <Frame className="w-full" dense spacing="sm">
        <FrameHeader>
          <div className="flex min-w-0 flex-col gap-px">
            <FrameTitle>标准知识库</FrameTitle>
            <FrameDescription className="flex flex-wrap items-center gap-1.5 text-xs">
              {hasControls ? (
                <>
                  <span>筛出 {filtered.length} 条</span>
                  <span
                    className="bg-input size-1 shrink-0 rounded-full"
                    aria-hidden="true"
                  />
                  <span>共 {rows.length} 条</span>
                </>
              ) : (
                <span>共 {rows.length} 条 <span aria-hidden="true" className="mx-1.5 inline-block size-1 shrink-0 rounded-full bg-muted-foreground/40" /> 按物料名称、牌号或标准编号检索</span>
              )}
            </FrameDescription>
          </div>
        </FrameHeader>

        <FramePanel className="p-0! shadow-none!">
          <div className="px-(--frame-panel-header-px) pt-(--frame-panel-header-py)">
            <Tabs
              value={activeTab}
              onValueChange={(value) => {
                setActiveTab(value as StandardTab)
                resetPagination()
              }}
            >
              <TabsList variant="line" className="gap-5">
                {TABS.map((tab) => (
                  <TabsTrigger
                    key={tab.value}
                    value={tab.value}
                    className="gap-2 px-0 pt-0 pb-(--frame-panel-header-py) text-sm"
                  >
                    <span>{tab.label}</span>
                    <span className="bg-muted text-muted-foreground inline-flex min-w-5 items-center justify-center rounded-md px-1.5 py-0.5 text-xs tabular-nums">
                      {tabCounts[tab.value]}
                    </span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>

          <Separator />

          <div className="flex flex-wrap items-center gap-2 px-(--frame-panel-header-px) py-2.5">
            <InputGroup className="w-full sm:w-[300px]">
              <InputGroupAddon>
                <SearchIcon aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                value={keyword}
                onChange={(event) => {
                  setKeyword(event.target.value)
                  resetPagination()
                }}
                placeholder="搜索物料、牌号或标准编号"
                aria-label="搜索标准"
              />
            </InputGroup>

            <FilterSelect
              value={categoryFilter}
              onChange={(value) => { setCategoryFilter(value); resetPagination() }}
              options={categoryOptions}
              width="w-[140px]"
              label="按分类筛选"
            />
            <FilterSelect
              value={subcatFilter}
              onChange={(value) => { setSubcatFilter(value); resetPagination() }}
              options={subcatOptions}
              width="w-[140px]"
              label="按类别筛选"
            />
            <FilterSelect
              value={updatedFilter}
              onChange={(value) => { setUpdatedFilter(value); resetPagination() }}
              options={updatedOptions}
              width="w-[130px]"
              label="按更新时间筛选"
            />

            {hasControls ? (
              <Button
                type="button"
                variant="outline"
                onClick={handleClear}
                className="shrink-0"
              >
                <FunnelXIcon className="size-4" aria-hidden="true" />
                清空
              </Button>
            ) : null}
          </div>

          <Separator />

          <DataGridScrollArea>
            <DataGridTable />
          </DataGridScrollArea>

          <Separator />

          <FrameFooter>
            <DataGridPagination />
          </FrameFooter>
        </FramePanel>
      </Frame>
    </DataGrid>
  )
}
