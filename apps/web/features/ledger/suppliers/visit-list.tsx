"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Building2,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  Images,
  Search,
} from "lucide-react"
import {
  type ColumnDef,
  type SortingState,
  useTable,
} from "@tanstack/react-table"

import {
  DataGrid,
  dataGridFeatures,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { cn } from "cn"
import { KPI_TONE, type KpiTone } from "@/features/suppliers/supplier-kpi-tone"
import type { VisitListData, VisitListRow } from "@/lib/supplier-visits"

/**
 * 考察报告列表。
 *
 * 10 篇记录，不做分页与复杂筛选：搜索框 + 年份 pills 一步直达；
 * 表格整行可点、考察日期可排序（默认倒序）、副行直接给结论摘要首句；
 * 手机降级为可整卡点的卡片列表，不横向滚动。
 * 2026-12-20 按资质管理页新基线重做（去掉申请中/资质到期占位卡、
 * 去掉条件构造器、去掉重复年份徽章与「查看」外链按钮）。
 */

function pctOf(a: number, b: number) {
  return b ? `${((a / b) * 100).toFixed(1)}%` : "—"
}

/** 考察日期距今多少天；非法或空返回 null（不猜）。 */
function daysAgoOf(dateStr: string): string | null {
  if (!dateStr) return null
  const t = Date.parse(dateStr)
  if (Number.isNaN(t)) return null
  const days = Math.floor((Date.now() - t) / 86_400_000)
  if (days <= 0) return "今天"
  return `距今 ${days} 天`
}

function KpiCard({
  label,
  icon,
  tone,
  value,
  unit,
  footnote,
  compactValue = false,
}: {
  label: string
  icon: React.ReactNode
  tone: KpiTone
  value: React.ReactNode
  unit?: string
  footnote: React.ReactNode
  compactValue?: boolean
}) {
  const style = KPI_TONE[tone]
  return (
    <Frame dense>
      <FramePanel
        className={cn(
          "flex h-full min-h-23 flex-col gap-2.5 px-4 py-3.5",
          style.panel
        )}
      >
        <span className="text-foreground/70 flex items-center gap-2 text-xs">
          <IconTile variant="soft" size="xs" className={style.tile}>
            {icon}
          </IconTile>
          {label}
        </span>
        <span
          className={cn(
            "text-[21px] leading-none font-semibold tracking-tight tabular-nums @2xl:text-2xl",
            compactValue && "text-xl @2xl:text-xl",
            style.ink
          )}
        >
          {value}
          {unit ? (
            <span className="ml-0.5 align-baseline text-sm font-medium">
              {unit}
            </span>
          ) : null}
        </span>
        <div className="text-muted-foreground mt-auto line-clamp-2 text-xs leading-4">
          {footnote}
        </div>
      </FramePanel>
    </Frame>
  )
}

const DETAIL_BASE = "/ledger/suppliers/visits"

function createColumns(): ColumnDef<DataGridFeatures, VisitListRow>[] {
  return [
    {
      id: "visitDate",
      accessorKey: "visitDate",
      header: ({ column }) => <DataGridColumnHeader column={column} />,
      cell: ({ row }) => {
        const ago = daysAgoOf(row.original.visitDate)
        return (
          <div className="flex min-w-0 flex-col">
            <Link
              href={`${DETAIL_BASE}/${row.original.id}`}
              aria-label={`查看 ${row.original.supplier} 考察报告`}
              onClick={(event) => event.stopPropagation()}
              className="focus-visible:outline-ring/50 text-[13px] whitespace-nowrap tabular-nums underline-offset-4 hover:underline focus-visible:outline-2"
            >
              {row.original.visitDate || "—"}
            </Link>
            {ago ? (
              <span className="text-muted-foreground text-[11px] leading-4 tabular-nums">
                {ago}
              </span>
            ) : null}
          </div>
        )
      },
      size: 132,
      enableSorting: true,
      meta: { headerTitle: "考察日期" },
    },
    {
      id: "supplier",
      accessorKey: "supplier",
      header: "供应商",
      cell: ({ row }) => (
        <span
          className="block truncate text-[13px] font-medium"
          title={row.original.supplier}
        >
          {row.original.supplier}
        </span>
      ),
      size: 440,
      enableSorting: false,
    },
    {
      id: "personnel",
      accessorKey: "personnel",
      header: "考察人员",
      cell: ({ row }) => {
        const value = row.original.personnel
        if (!value) {
          return <span className="text-muted-foreground text-xs">未记录</span>
        }
        const names = value.split(/[、,，;；\s]+/).filter(Boolean)
        return (
          <div className="flex min-w-0 items-center gap-1.5" title={value}>
            <Avatar
              size="sm"
              className="size-5 rounded-none"
              aria-hidden="true"
            >
              <AvatarFallback className="rounded-none text-[10px]">
                {(names[0] ?? value).slice(0, 1)}
              </AvatarFallback>
            </Avatar>
            <span className="text-foreground/80 truncate text-xs">{value}</span>
          </div>
        )
      },
      size: 190,
      enableSorting: false,
    },
    {
      id: "photos",
      accessorKey: "photoCount",
      header: "照片",
      cell: ({ row }) =>
        row.original.photoCount > 0 ? (
          <Badge variant="secondary" className="tabular-nums">
            <Images aria-hidden="true" />
            {row.original.photoCount} 张
          </Badge>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      size: 92,
      enableSorting: false,
    },
    {
      id: "go",
      header: "",
      cell: ({ row }) => (
        <span className="flex justify-end">
          <ChevronRight
            className="text-muted-foreground/60 size-4"
            aria-hidden="true"
          />
          <span className="sr-only">查看 {row.original.supplier} 考察报告</span>
        </span>
      ),
      size: 44,
      enableSorting: false,
    },
  ]
}

export function VisitListView({ data }: { data: VisitListData }) {
  const router = useRouter()
  const [search, setSearch] = useState("")
  const [year, setYear] = useState("all")
  const [sorting, setSorting] = useState<SortingState>([
    { id: "visitDate", desc: true },
  ])
  const columns = useMemo(() => createColumns(), [])

  const years = useMemo(() => {
    const counts = new Map<string, number>()
    for (const row of data.rows) {
      const value = (row.visitDate || "").slice(0, 4)
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [data.rows])

  const filteredRows = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return data.rows.filter((row) => {
      if (year !== "all" && !(row.visitDate || "").startsWith(year)) return false
      if (!keyword) return true
      return `${row.supplier} ${row.theme} ${row.summary} ${row.personnel}`
        .toLowerCase()
        .includes(keyword)
    })
  }, [data.rows, search, year])

  const table = useTable({
    features: dataGridFeatures,
    data: filteredRows,
    columns,
    getRowId: (row) => String(row.id),
    state: { sorting },
    // 表头点击在倒序/正序之间切换：DataGridColumnHeader 对 desc 列会
    // clearSorting 变成空数组，这里兜成升序，避免第一下点击看着没反应。
    onSortingChange: (updater) => {
      setSorting((current) => {
        const next = typeof updater === "function" ? updater(current) : updater
        return next.length === 0 ? [{ id: "visitDate", desc: false }] : next
      })
    },
    // 筛掉行后不自动改排序；年份/搜索变化只重算过滤结果。
    autoResetPageIndex: false,
  })
  const sortedRows = table.getRowModel().rows.map((row) => row.original)

  const { stats } = data
  const maxPhotos = data.rows.reduce(
    (max, row) => Math.max(max, row.photoCount),
    0
  )
  const unitPerSupplier =
    stats.visitTotal > 0 && stats.coveredSuppliers === stats.visitTotal
      ? "每家 1 篇"
      : `覆盖 ${stats.coveredSuppliers} 家`
  const desc = sorting[0]?.desc !== false && sorting.length > 0

  function clearFilters() {
    setSearch("")
    setYear("all")
  }
  const hasFilter = search.trim() !== "" || year !== "all"

  return (
    <div className="@container flex min-w-0 flex-col gap-3">
      <h1 className="sr-only">考察报告</h1>

      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        <KpiCard
          label="考察报告"
          icon={<ClipboardList />}
          tone="info"
          value={stats.visitTotal}
          unit="篇"
          footnote={
            years.length > 0
              ? years
                  .map(([value, count]) => `${value} 年 ${count} 篇`)
                  .join(" · ")
              : "暂无考察报告"
          }
        />
        <KpiCard
          label="覆盖供应商"
          icon={<Building2 />}
          tone="success"
          value={stats.coveredSuppliers}
          unit="家"
          footnote={`${unitPerSupplier}，占全部 ${stats.supplierTotal} 家的 ${pctOf(stats.coveredSuppliers, stats.supplierTotal)}`}
        />
        <KpiCard
          label="现场照片"
          icon={<Images />}
          tone="muted"
          value={stats.photoTotal}
          unit="张"
          footnote={
            stats.visitTotal > 0
              ? `平均每篇 ${(stats.photoTotal / stats.visitTotal).toFixed(1)} 张 · 最多 ${maxPhotos} 张`
              : "暂无现场照片"
          }
        />
        <KpiCard
          label="最近考察"
          icon={<CalendarClock />}
          tone="muted"
          value={stats.latestVisitDate || "—"}
          footnote={
            stats.latestVisitDate
              ? `${stats.latestVisitGapDays !== null ? `距今 ${stats.latestVisitGapDays} 天 · ` : ""}${stats.latestVisitSupplier}`
              : "暂无考察记录"
          }
          compactValue
        />
      </div>

      <DataGrid
        table={table}
        recordCount={filteredRows.length}
        onRowClick={(row) => router.push(`${DETAIL_BASE}/${row.id}`)}
      >
        <Frame>
          <FrameHeader>
            <div className="flex items-center gap-2.5">
              <IconTile size="sm">
                <ClipboardList />
              </IconTile>
              <div className="min-w-0">
                <FrameTitle>考察报告</FrameTitle>
                <FrameDescription className="text-xs">
                  {hasFilter
                    ? `筛选出 ${filteredRows.length} 篇，共 ${data.rows.length} 篇`
                    : `共 ${data.rows.length} 篇 · 点击任意一行查看全文`}
                </FrameDescription>
              </div>
            </div>
          </FrameHeader>
          <FramePanel className="p-0">
            <div className="border-border flex flex-col gap-2 border-b px-4 py-2.5 @3xl:min-h-12 @3xl:flex-row @3xl:items-center @3xl:gap-2 @3xl:py-0">
              <div className="relative min-w-0 flex-1 @3xl:w-[272px] @3xl:flex-none">
                <Search
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="搜索供应商、主题或人员"
                  aria-label="搜索供应商、主题或人员"
                  className="border-border bg-card placeholder:text-muted-foreground focus-visible:ring-ring h-8 w-full border pr-2.5 pl-8 text-xs focus-visible:ring-2 focus-visible:outline-none"
                />
              </div>
              <Select
                value={year}
                onValueChange={(value) => {
                  if (value) setYear(String(value))
                }}
              >
                <SelectTrigger
                  aria-label="按年份筛选"
                  className="border-border bg-card h-8 w-full justify-between px-2.5 text-xs @3xl:w-fit"
                >
                  <SelectValue>
                    {year === "all"
                      ? "全部年份"
                      : `${year} 年（${years.find(([value]) => value === year)?.[1] ?? 0} 篇）`}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent align="start">
                  <SelectItem value="all">全部年份</SelectItem>
                  {years.map(([value, count]) => (
                    <SelectItem key={value} value={value}>
                      {value} 年（{count} 篇）
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-muted-foreground hidden text-xs @3xl:order-3 @3xl:ml-auto @3xl:inline">
                按考察日期{desc ? "倒序" : "正序"}
              </span>
            </div>

            {filteredRows.length === 0 ? (
              <Empty className="py-16">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Search />
                  </EmptyMedia>
                  <EmptyTitle>没有匹配的考察报告</EmptyTitle>
                  <EmptyDescription>
                    换个关键词，或切换年份看全部 {data.rows.length} 篇。
                  </EmptyDescription>
                </EmptyHeader>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={clearFilters}
                >
                  清除筛选
                </Button>
              </Empty>
            ) : (
              <>
                <div className="hidden sm:block">
                  <DataGridScrollArea>
                    <DataGridTable />
                  </DataGridScrollArea>
                </div>
                <div className="flex flex-col sm:hidden">
                  {sortedRows.map((row) => (
                    <Link
                      key={row.id}
                      href={`${DETAIL_BASE}/${row.id}`}
                      className="focus-visible:ring-ring flex flex-col gap-1 border-b border-border px-3.5 py-3 last:border-b-0 focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <span className="text-muted-foreground flex items-center justify-between text-xs tabular-nums">
                        {row.visitDate || "—"}
                        <ChevronRight
                          className="text-muted-foreground/60 size-4"
                          aria-hidden="true"
                        />
                      </span>
                      <span className="text-[13px] leading-snug font-semibold">
                        {row.supplier}
                      </span>
                      <span className="text-muted-foreground mt-0.5 flex items-center justify-between text-xs">
                        <span className="truncate">
                          {row.personnel || "未记录人员"}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {row.photoCount > 0
                            ? `${row.photoCount} 张照片`
                            : "无照片"}
                        </span>
                      </span>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </FramePanel>
        </Frame>
      </DataGrid>
    </div>
  )
}
