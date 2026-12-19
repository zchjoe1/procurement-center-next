"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { ClipboardList, ExternalLink } from "lucide-react"
import { type ColumnDef, useTable } from "@tanstack/react-table"

import { Badge } from "@/components/reui/badge"
import {
  DataGrid,
  dataGridFeatures,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Filters } from "@/components/reui/filters/filters"
import {
  createFilterQuery,
  flattenFilterConditions,
} from "@/components/reui/filters/filters-query"
import type { FilterField, FilterQuery } from "@/components/reui/filters/filters-types"
import type { VisitListData, VisitListRow } from "@/lib/supplier-visits"

/**
 * 考察报告列表。
 *
 * 结构照老系统：4 张统计卡 → 搜索 → 表格 5 列（日期最左、供应商主行公司名 +
 * 副行报告主题）→ 10 行一屏无分页。390 降级为卡片列表，不横向滚动。
 * 表格用仓库标准的 DataGrid；没有「上传 / 删除」——新版只读。
 * 统计卡数字全部直读库，资质到期带口径说明（只算未被替代的证件）。
 */

/**
 * 年份徽章：分类色只表达身份，不表达好坏。
 * 映射固定：2026 → info（紫），其余年份 → outline（中性灰）；
 * 排序、筛选、翻页都不改变某一年的颜色。
 */
function YearBadge({ year }: { year: string }) {
  if (!year) return null
  return (
    <Badge
      variant={year === "2026" ? "info-light" : "outline"}
      className="tabular-nums print:hidden"
    >
      {year}
    </Badge>
  )
}

function createColumns(): ColumnDef<DataGridFeatures, VisitListRow>[] {
  return [
    {
      id: "visitDate",
      accessorKey: "visitDate",
      header: "考察日期",
      cell: ({ row }) => (
        <div className="flex flex-col items-start gap-1">
          <span className="whitespace-nowrap tabular-nums">
            {row.original.visitDate || "—"}
          </span>
          <YearBadge year={(row.original.visitDate || "").slice(0, 4)} />
        </div>
      ),
      size: 132,
    },
    {
      id: "supplier",
      accessorKey: "supplier",
      header: "供应商",
      cell: ({ row }) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-[13px]" title={row.original.supplier}>
            {row.original.supplier}
          </span>
          <span className="truncate text-xs text-muted-foreground" title={row.original.title}>
            {row.original.theme}
          </span>
        </div>
      ),
      size: 320,
    },
    {
      id: "personnel",
      accessorKey: "personnel",
      header: "考察人员",
      cell: ({ row }) => (
        <span className="truncate text-[13px]" title={row.original.personnel}>
          {row.original.personnel || "—"}
        </span>
      ),
      size: 200,
    },
    {
      id: "photos",
      accessorKey: "photoCount",
      header: "资料",
      cell: ({ row }) =>
        row.original.photoCount > 0 ? (
          <Badge variant="outline" className="tabular-nums">
            {row.original.photoCount} 图
          </Badge>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      size: 100,
    },
    {
      id: "action",
      header: "",
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="sm"
          render={<Link href={`/ledger/suppliers/visits/${row.original.id}`} />}
        >
          查看
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </Button>
      ),
      size: 96,
    },
  ]
}

const FILTER_FIELDS: FilterField[] = [
  { id: "supplier", label: "供应商", type: "text", placeholder: "输入供应商名称" },
  { id: "theme", label: "主题", type: "text", placeholder: "输入报告主题" },
  { id: "summary", label: "结论", type: "text", placeholder: "输入结论关键词" },
]

const FILTER_LABELS = {
  addFilter: "添加筛选",
  clearAll: "清除",
  builderEmpty: "还没有筛选条件",
  builderEmptyHint: "按供应商、主题或结论添加条件来缩小范围",
  showRecords: "按以下条件筛选",
}

const FILTER_OPERATOR_LABELS: Record<string, string> = {
  contains: "包含",
  not_contains: "不包含",
  is: "等于",
  is_not: "不等于",
}

function visitMatches(row: VisitListRow, field: string, operator: string, value: unknown) {
  const source =
    field === "supplier"
      ? row.supplier
      : field === "theme"
        ? row.theme
        : field === "summary"
          ? row.summary
          : ""
  const text = String(source ?? "").toLowerCase()
  const needle = String(value ?? "").trim().toLowerCase()
  if (!needle) return true
  if (operator === "is") return text === needle
  if (operator === "is_not") return text !== needle
  if (operator === "not_contains") return !text.includes(needle)
  return text.includes(needle)
}

export function VisitListView({ data }: { data: VisitListData }) {
  const [query, setQuery] = useState<FilterQuery>(() => createFilterQuery())
  const columns = useMemo(() => createColumns(), [])

  const rows = useMemo(() => {
    const conditions = flattenFilterConditions(query)
    if (conditions.length === 0) return data.rows
    return data.rows.filter((row) =>
      conditions.every((condition) =>
        visitMatches(row, condition.field, condition.operator, condition.values[0])
      )
    )
  }, [data.rows, query])

  const table = useTable({
    features: dataGridFeatures,
    data: rows,
    columns,
    getRowId: (row) => String(row.id),
  })

  const { stats } = data

  return (
    <div className="flex flex-col gap-3">
      <h1 className="sr-only">考察报告</h1>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: "供应商",
            value: stats.supplierTotal,
            desc: `定点 ${stats.designated} · 非定点 ${stats.nonDesignated}`,
          },
          {
            label: "考察报告",
            value: stats.visitTotal,
            desc: `现场照片 ${stats.photoTotal} 张`,
          },
          {
            label: "资质到期",
            value: stats.certExpiring,
            desc: `只算未被替代的证件；已替代旧证 ${stats.certSupersededExpired} 张不计`,
          },
          {
            label: "申请中",
            value: stats.pendingApplications,
            desc: "新版无供应商申请流程，此卡恒为 0",
          },
        ].map((item) => (
          <Frame key={item.label} className="h-full">
            <FramePanel className="px-3 py-2.5">
              <div className="text-xs text-muted-foreground">{item.label}</div>
              <div className="mt-1 text-[22px] leading-7 font-semibold tabular-nums">
                {item.value}
              </div>
              <div className="mt-0.5 text-xs leading-4 text-muted-foreground">{item.desc}</div>
            </FramePanel>
          </Frame>
        ))}
      </div>

      {/* 筛选走 ReUI filters（basic 条件栏），不手拼 Input + 图标 */}
      <Filters
        fields={FILTER_FIELDS}
        query={query}
        onQueryChange={setQuery}
        variant="basic"
        size="sm"
        showClear
        labels={FILTER_LABELS}
        operatorLabels={FILTER_OPERATOR_LABELS}
      />

      {/* 390 用下面的卡片列表，表格不参与布局（DataGrid 不透传 className，所以包一层） */}
      <div className="max-md:hidden">
      <DataGrid table={table} recordCount={rows.length}>
        <Frame>
          <FrameHeader>
            <div className="flex items-center gap-2.5">
              <IconTile size="sm">
                <ClipboardList />
              </IconTile>
              <div className="min-w-0">
                <FrameTitle>考察记录</FrameTitle>
                <FrameDescription className="text-xs">
                  {rows.length === data.rows.length
                    ? `全部 ${data.rows.length} 篇，按考察日期倒序`
                    : `筛选出 ${rows.length} 篇，共 ${data.rows.length} 篇`}
                </FrameDescription>
              </div>
            </div>
          </FrameHeader>
          <FramePanel className="p-0">
            {rows.length === 0 ? (
              <Empty className="py-16">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ClipboardList />
                  </EmptyMedia>
                  <EmptyTitle>没有匹配的考察报告</EmptyTitle>
                  <EmptyDescription>
                    换个关键词试试，或清空搜索看全部 {data.rows.length} 篇。
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <DataGridScrollArea>
                <DataGridTable />
              </DataGridScrollArea>
            )}
          </FramePanel>
        </Frame>
      </DataGrid>
      </div>

      {/* 390：表格降级为卡片列表，日期/供应商/摘要/状态竖排 */}
      <div className="flex flex-col gap-2 md:hidden">
        {rows.length === 0 ? (
          <Frame>
            <Empty className="py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ClipboardList />
                </EmptyMedia>
                <EmptyTitle>没有匹配的考察报告</EmptyTitle>
                <EmptyDescription>
                  换个条件试试，或清除筛选看全部 {data.rows.length} 篇。
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </Frame>
        ) : (
          rows.map((row) => (
            <Frame key={row.id}>
              <FramePanel className="flex flex-col gap-2 px-3 py-3">
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="flex items-center gap-2">
                    <span className="tabular-nums">{row.visitDate || "—"}</span>
                    <YearBadge year={(row.visitDate || "").slice(0, 4)} />
                  </span>
                  {row.photoCount > 0 ? (
                    <Badge variant="outline" className="tabular-nums">
                      {row.photoCount} 图
                    </Badge>
                  ) : null}
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[13px] font-medium">{row.supplier}</span>
                  <span className="text-xs text-muted-foreground">{row.theme}</span>
                </div>
                {row.summary ? (
                  <p className="line-clamp-2 text-xs leading-4 text-muted-foreground">
                    {row.summary}
                  </p>
                ) : null}
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs text-muted-foreground">
                    {row.personnel || "未记录考察人员"}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    render={<Link href={`/ledger/suppliers/visits/${row.id}`} />}
                  >
                    查看
                  </Button>
                </div>
              </FramePanel>
            </Frame>
          ))
        )}
      </div>
    </div>
  )
}
