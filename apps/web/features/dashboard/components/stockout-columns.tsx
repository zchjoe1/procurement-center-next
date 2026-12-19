import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { Badge } from "@/components/reui/badge"
import { type ColumnDef } from "@tanstack/react-table"

import type { StockoutRow } from "../ops-types"

/** 吨位统一保留一位小数，缺省 0 位；表格里数字一律 tabular-nums。 */
const tons = (value: number) =>
  value.toLocaleString("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  })

export function MaterialCell({ row }: { row: StockoutRow }) {
  return (
    <div className="min-w-0">
      <div className="truncate text-sm font-medium">{row.name}</div>
      <div className="truncate text-xs text-muted-foreground">
        {[row.spec, row.category].filter(Boolean).join(" · ") || row.code}
      </div>
    </div>
  )
}

export function QtyCell({ row }: { row: StockoutRow }) {
  return (
    <div className="min-w-0 text-sm tabular-nums">
      <span
        className={
          row.status === "out"
            ? "font-semibold text-destructive"
            : "font-medium text-warning-foreground"
        }
      >
        {tons(row.qty)}
      </span>
      <span className="text-muted-foreground"> / {tons(row.safety)}</span>
    </div>
  )
}

export function GapCell({ row }: { row: StockoutRow }) {
  return (
    <div
      className={`min-w-0 text-sm font-medium tabular-nums ${
        row.status === "out" ? "text-destructive" : "text-warning-foreground"
      }`}
    >
      {tons(row.gap)}
    </div>
  )
}

export function SuggestCell({ row }: { row: StockoutRow }) {
  return (
    <div className="min-w-0 text-sm tabular-nums">{tons(row.suggest)}</div>
  )
}

export function DaysCell({ row }: { row: StockoutRow }) {
  // inv_days 是「按当前出库速度还能撑几天」，为空表示没有出库记录。
  return (
    <div className="min-w-0 text-sm tabular-nums">
      {row.invDays == null ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <>
          {row.invDays}
          <span className="text-xs text-muted-foreground"> 天</span>
        </>
      )}
    </div>
  )
}

export function StatusCell({ row }: { row: StockoutRow }) {
  // warning 实心底 RGB(240,177,0) 上白字对比度只有 1.91，改用 warning-foreground
  // 深褐字（对比度 4.58）；destructive 底白字 4.77，可直接用。
  return row.status === "out" ? (
    <Badge variant="destructive-light">
      缺货
    </Badge>
  ) : (
    <Badge variant="warning-light">
      不足
    </Badge>
  )
}

export function createStockoutColumns(): ColumnDef<
  DataGridFeatures,
  StockoutRow
>[] {
  return [
    {
      accessorKey: "name",
      id: "name",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility={true} />
      ),
      cell: ({ row }) => <MaterialCell row={row.original} />,
      size: 240,
      minSize: 170,
      enableSorting: true,
      enableHiding: false,
      enableResizing: true,
      meta: {
        headerTitle: "材料",
        autoSize: true,
        cellClassName: "ps-4!",
        headerClassName: "ps-4!",
      },
    },
    {
      accessorKey: "qty",
      id: "qty",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility={true} />
      ),
      cell: ({ row }) => <QtyCell row={row.original} />,
      size: 120,
      enableSorting: true,
      enableHiding: false,
      enableResizing: true,
      meta: { headerTitle: "现存 / 安全" },
    },
    {
      accessorKey: "gap",
      id: "gap",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility={true} />
      ),
      cell: ({ row }) => <GapCell row={row.original} />,
      size: 110,
      enableSorting: true,
      enableHiding: false,
      enableResizing: true,
      meta: { headerTitle: "缺口" },
    },
    {
      accessorKey: "suggest",
      id: "suggest",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility={true} />
      ),
      cell: ({ row }) => <SuggestCell row={row.original} />,
      size: 110,
      enableSorting: true,
      enableHiding: false,
      enableResizing: true,
      meta: { headerTitle: "建议采购" },
    },
    {
      accessorKey: "invDays",
      id: "invDays",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility={true} />
      ),
      cell: ({ row }) => <DaysCell row={row.original} />,
      size: 110,
      enableSorting: true,
      enableHiding: false,
      enableResizing: true,
      meta: { headerTitle: "库存天数" },
    },
    {
      accessorKey: "status",
      id: "status",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility={true} />
      ),
      cell: ({ row }) => <StatusCell row={row.original} />,
      size: 100,
      enableSorting: true,
      enableHiding: false,
      enableResizing: true,
      meta: {
        headerTitle: "状态",
        cellClassName: "pe-4!",
        headerClassName: "pe-4!",
      },
    },
  ]
}
