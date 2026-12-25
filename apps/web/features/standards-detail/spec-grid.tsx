"use client"

// ReUI Data Grid reads live TanStack table instances; opt out of React Compiler.
"use no memo"

import { useMemo } from "react"
import {
  DataGrid,
  dataGridFeatures,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { useTable, type ColumnDef } from "@tanstack/react-table"
import { cn } from "cn"
import { LayersIcon } from "lucide-react"

import type { SpecTable } from "./data"
import {
  hasGradeColumn,
  SPEC_COL_MIN_PX,
  SPEC_GRADE_COL_PX,
  specCellText,
  specGridMinWidth,
  specVariantModel,
  specValueColumns,
  splitVariantGrade,
  toSpecGridRows,
  type SpecGridRow,
  type SpecVariantModel,
} from "./spec-grid-model"

/** 变体后缀徽标（如「大理石(粗)」的「粗」），配色取站点蓝令牌。 */
function VariantBadge({ label }: { label: string }) {
  return (
    <span
      title="同一材料的变体规格"
      className="ml-1 inline-flex h-4 items-center rounded px-1 align-middle text-[10px] leading-4 font-semibold bg-[color-mix(in_oklab,var(--color-blue-500)_12%,var(--background))] text-[var(--color-blue-600)]"
    >
      {label}
    </span>
  )
}

/** 与基础牌号不同的指标/粒度单元格底色，配色取站点绿令牌。 */
const DIFF_CELL_CLASS =
  "bg-[color-mix(in_oklab,var(--color-green-500)_5%,var(--background))]"

function SpecEmpty({ table }: { table: SpecTable }) {
  return (
    <Empty className="m-4 rounded-md border border-dashed border-border py-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <LayersIcon />
        </EmptyMedia>
        <EmptyTitle>未登记{table.title}数据</EmptyTitle>
        <EmptyDescription>
          该标准暂未提供{table.title}，以标准原文为准。
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

/** 手机端：一个牌号一条折叠卡，默认展开第一个，展开后逐项列出指标与要求值。 */
function SpecCards({
  table,
  variantAnchor,
}: {
  table: SpecTable
  variantAnchor: string
}) {
  const rows = useMemo(() => toSpecGridRows(table), [table])
  const withGrade = useMemo(() => hasGradeColumn(table), [table])
  const valueColumns = useMemo(() => specValueColumns(table), [table])
  const variants = useMemo(
    () => specVariantModel(rows, valueColumns, variantAnchor),
    [rows, valueColumns, variantAnchor]
  )

  if (rows.length === 0) return <SpecEmpty table={table} />

  return (
    <div className="flex flex-col divide-y divide-border md:hidden">
      {rows.map((row, index) => {
        const filled = valueColumns.filter((column) => {
          const text = specCellText(row, column.index)
          return text !== "—"
        }).length
        return (
          <Collapsible
            key={row.id}
            defaultOpen={index === 0}
            className="group/collapsible"
          >
            <CollapsibleTrigger
              type="button"
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left hover:bg-muted/40"
            >
              <span className="flex min-w-0 flex-1 items-center text-xs font-semibold tabular-nums">
                <span className="min-w-0 truncate">
                  {withGrade
                    ? variants.variants.has(index)
                      ? splitVariantGrade(row.grade).base
                      : row.grade || "—"
                    : `第 ${index + 1} 行`}
                </span>
                {variants.variants.has(index) ? (
                  <VariantBadge label={variants.variants.get(index)!} />
                ) : null}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {filled}/{valueColumns.length} 项
              </span>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="border-t border-border divide-y divide-border px-3 pt-1 pb-2">
                {valueColumns.map((column) => (
                  <div
                    key={column.id}
                    className={cn(
                      "flex min-w-0 items-center justify-between gap-x-3 py-2",
                      variants.diffCells.has(`${index}:${column.index}`) &&
                        DIFF_CELL_CLASS
                    )}
                  >
                    <span className="truncate text-xs font-medium text-foreground">
                      {column.title}
                    </span>
                    <span className="shrink-0 text-xs text-foreground/80 tabular-nums">
                      {specCellText(row, column.index)}
                    </span>
                  </div>
                ))}
              </div>
            </CollapsibleContent>
          </Collapsible>
        )
      })}
    </div>
  )
}

function SpecGrid({
  table,
  variantAnchor,
}: {
  table: SpecTable
  variantAnchor: string
}) {
  const rows = useMemo(() => toSpecGridRows(table), [table])
  const withGrade = useMemo(() => hasGradeColumn(table), [table])
  const minWidth = useMemo(() => specGridMinWidth(table), [table])
  const valueColumns = useMemo(() => specValueColumns(table), [table])
  const variants = useMemo<SpecVariantModel>(
    () => specVariantModel(rows, valueColumns, variantAnchor),
    [rows, valueColumns, variantAnchor]
  )

  const columns = useMemo<ColumnDef<DataGridFeatures, SpecGridRow>[]>(() => {
    const gradeColumns: ColumnDef<DataGridFeatures, SpecGridRow>[] = withGrade
      ? [
          {
            id: "grade",
            enableSorting: false,
            accessorFn: (row) => row.grade,
            header: ({ column }) => (
              <DataGridColumnHeader title="牌号" column={column} />
            ),
            cell: ({ row }) => {
              const tag = variants.variants.get(row.index)
              return (
                <span className="block text-left whitespace-nowrap">
                  {tag ? splitVariantGrade(row.original.grade).base : row.original.grade || "—"}
                  {tag ? <VariantBadge label={tag} /> : null}
                </span>
              )
            },
            size: SPEC_GRADE_COL_PX,
            minSize: SPEC_GRADE_COL_PX,
            meta: {
              headerClassName: "text-left",
              cellClassName: "text-left",
            },
          },
        ]
      : []

    const specColumns: ColumnDef<DataGridFeatures, SpecGridRow>[] =
      valueColumns.map((column) => ({
        id: column.id,
        enableSorting: false,
        accessorFn: (row) => row.values[column.index] ?? "",
        header: ({ column: gridColumn }) => (
          <DataGridColumnHeader
            title={column.title}
            column={gridColumn}
            className="w-full justify-end"
          />
        ),
        cell: ({ row }) => {
          const isDiff = variants.diffCells.has(`${row.index}:${column.index}`)
          return (
            <span
              data-variant-diff={isDiff ? "" : undefined}
              title={
                isDiff ? `与基础牌号 ${variants.baseGrade} 不同` : undefined
              }
              className="block text-right whitespace-nowrap tabular-nums"
            >
              {specCellText(row.original, column.index)}
            </span>
          )
        },
        size: column.width,
        minSize: SPEC_COL_MIN_PX,
        meta: {
          headerClassName: "text-right",
          cellClassName: "text-right",
        },
      }))

    return [...gradeColumns, ...specColumns]
  }, [valueColumns, variants, withGrade])

  const grid = useTable({
    features: dataGridFeatures,
    data: rows,
    columns,
    getRowId: (row) => row.id,
    // Specification matrices are never paged; render every parsed row.
    manualPagination: true,
  })

  return (
    <div className="w-full">
      {/* 宽屏：原 ReUI Data Grid 矩阵；手机端：与质量明细同款折叠卡 */}
      <div className="hidden md:block [&_td:has([data-variant-diff])]:bg-[color-mix(in_oklab,var(--color-green-500)_5%,var(--background))]">
        <DataGrid
          table={grid}
          recordCount={rows.length}
          emptyMessage={<SpecEmpty table={table} />}
          tableLayout={{
            dense: true,
            width: "fixed",
            headerBorder: true,
            rowBorder: true,
            // Keep the original spec-matrix column separators (single lines).
            cellBorder: true,
            headerSticky: false,
            headerBackground: false,
            columnsResizable: false,
            columnsVisibility: false,
            columnsMovable: false,
            columnsPinnable: false,
            rowsDraggable: false,
            rowsPinnable: false,
            cellSelection: false,
          }}
        >
          <DataGridScrollArea orientation="horizontal">
            <div style={{ minWidth }}>
              <DataGridTable />
            </div>
          </DataGridScrollArea>
        </DataGrid>
      </div>
      <SpecCards table={table} variantAnchor={variantAnchor} />
    </div>
  )
}

/**
 * Read-only specifications for one standards section: each table is its own
 * ReUI Data Grid on desktop, and a collapsible card list on narrow screens.
 * The card is the outer border via the surrounding `VerificationSection` (`dense`),
 * with no pagination/search/filters.
 */
export function SpecMatrix({
  table,
  variantAnchor = "",
}: {
  table: SpecTable
  variantAnchor?: string
}) {
  if (table.columns.length === 0) return <SpecEmpty table={table} />
  return <SpecGrid table={table} variantAnchor={variantAnchor} />
}
