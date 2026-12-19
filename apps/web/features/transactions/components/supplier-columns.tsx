"use client"

// cell 读行内实时数据，Table 实例不能被 Compiler 缓存。
"use no memo"

import { type ReactNode } from "react"
import { Badge } from "@/components/reui/badge"
import { GradeBadge } from "@/features/suppliers/grade-badge"

export { GradeBadge }

import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import {
  DataGridTableRowSelect,
  DataGridTableRowSelectAll,
} from "@/components/reui/data-grid/data-grid-table"
import { type ColumnDef } from "@tanstack/react-table"
import { Skeleton } from "@/components/ui/skeleton"

import { type AuditEvent } from "./data"
import { StopRowClick } from "./columns"

/**
 * 供应商明细表列：沿用 solution-dev-ops-2 原生 DataGrid 列组件与版式，
 * 只把显示内容从审计占位换成真实供应商字段。台账页仍用 createAuditColumns。
 * 列表不展示建档/登记时间（生产库该列缺失时整列都是「未记录」，无信息量）。
 */
function Cell({ children }: { children: ReactNode }) {
  return <span className="text-sm">{children}</span>
}

/** 表格单元格的空值占位：空串与「—」都统一成「—」。 */
function orDash(value: string | undefined | null) {
  const text = (value ?? "").trim()
  return text && text !== "—" ? text : "—"
}

export function createSupplierColumns(): ColumnDef<DataGridFeatures, AuditEvent>[] {
  return [
    {
      id: "select",
      header: () => <DataGridTableRowSelectAll />,
      cell: ({ row }) => (
        <StopRowClick>
          <DataGridTableRowSelect row={row} />
        </StopRowClick>
      ),
      size: 36,
      enableSorting: false,
      enableResizing: false,
      enableHiding: false,
      meta: { skeleton: <Skeleton className="size-4" /> },
    },
    {
      id: "name",
      accessorFn: (event) => event.supplier?.name ?? event.resource.name,
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => (
        <span
          className="text-foreground block truncate text-sm font-medium"
          title={row.original.supplier?.name ?? row.original.resource.name}
        >
          {row.original.supplier?.name ?? row.original.resource.name}
        </span>
      ),
      size: 220,
      enableHiding: false,
      meta: {
        headerTitle: "供应商",
        skeleton: <Skeleton className="h-4 w-32" />,
      },
    },
    {
      id: "grade",
      accessorFn: (event) => event.supplier?.grade ?? "—",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => <GradeBadge grade={row.original.supplier?.grade ?? ""} />,
      size: 88,
      enableSorting: true,
      meta: {
        headerTitle: "分级",
        skeleton: <Skeleton className="h-5 w-12 rounded-full" />,
      },
    },
    {
      id: "designated",
      accessorFn: (event) => event.supplier?.designated ?? "—",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => (
        <Badge variant={row.original.outcome === "success" ? "success-outline" : "warning-outline"}>
          {row.original.supplier?.designated ?? "—"}
        </Badge>
      ),
      size: 96,
      enableSorting: true,
      meta: {
        headerTitle: "定点",
        skeleton: <Skeleton className="h-5 w-16 rounded-full" />,
      },
    },
    {
      id: "cert",
      accessorFn: (event) => event.supplier?.certCount ?? 0,
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => (
        <Cell>{row.original.supplier?.certCount ?? 0} 张</Cell>
      ),
      size: 80,
      enableSorting: true,
      meta: {
        headerTitle: "资质",
        skeleton: <Skeleton className="h-4 w-12" />,
      },
    },
    {
      id: "visit",
      accessorFn: (event) => event.supplier?.visitCount ?? 0,
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => (
        <Cell>{row.original.supplier?.visitCount ?? 0} 份</Cell>
      ),
      size: 80,
      enableSorting: true,
      meta: {
        headerTitle: "考察",
        skeleton: <Skeleton className="h-4 w-12" />,
      },
    },
    {
      id: "contact",
      accessorFn: (event) => event.supplier?.contact ?? "—",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => (
        <Cell>{row.original.supplier?.contact ?? "—"}</Cell>
      ),
      size: 100,
      meta: {
        headerTitle: "联系人",
        skeleton: <Skeleton className="h-4 w-16" />,
      },
    },
    {
      // 电话字段从未填过（269 家全空），整列零信息；换成本就有的供货物资。
      id: "materials",
      accessorFn: (event) => event.supplier?.materials ?? "—",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => {
        const materials = row.original.supplier?.materials ?? "—"
        return (
          <span
            className="text-muted-foreground block max-w-32 truncate text-xs"
            title={materials}
          >
            {materials}
          </span>
        )
      },
      size: 116,
      enableSorting: false,
      meta: {
        headerTitle: "供货物资",
        skeleton: <Skeleton className="h-4 w-24" />,
      },
    },
    {
      id: "address",
      accessorFn: (event) => event.supplier?.address ?? "—",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => {
        const address = orDash(row.original.supplier?.address)
        return (
          <span
            className="text-muted-foreground block truncate text-xs"
            title={address}
          >
            {address}
          </span>
        )
      },
      size: 192,
      enableSorting: false,
      meta: {
        headerTitle: "地址",
        skeleton: <Skeleton className="h-4 w-32" />,
      },
    },
  ]
}
