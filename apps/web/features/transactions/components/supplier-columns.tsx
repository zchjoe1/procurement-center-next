"use client"

// cell 读行内实时数据，Table 实例不能被 Compiler 缓存。
"use no memo"

import { type ReactNode } from "react"
import { Badge } from "@/components/reui/badge"
import { GradeBadge } from "@/features/suppliers/grade-badge"
import { supplierInitialOf } from "@/features/suppliers/supplier-initial"
import { supplierMaterialList } from "@/features/suppliers/supplier-materials"

export { GradeBadge }

import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { type ColumnDef, type Row } from "@tanstack/react-table"
import { Skeleton } from "@/components/ui/skeleton"

import { type AuditEvent } from "./data"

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
      id: "name",
      accessorFn: (event) => event.supplier?.name ?? event.resource.name,
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => {
        const name = row.original.supplier?.name ?? row.original.resource.name
        return (
          <span className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="border-border bg-muted text-muted-foreground flex size-7 flex-none items-center justify-center rounded-md border text-xs leading-none font-semibold"
            >
              {supplierInitialOf(name)}
            </span>
            <span
              className="text-foreground block truncate text-sm font-medium"
              title={name}
            >
              {name}
            </span>
          </span>
        )
      },
      size: 264,
      enableSorting: true,
      enableHiding: false,
      sortFn: (
        a: Row<DataGridFeatures, AuditEvent>,
        b: Row<DataGridFeatures, AuditEvent>
      ) =>
        String(a.getValue("name")).localeCompare(String(b.getValue("name")), "zh-CN"),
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
        <Badge variant={row.original.outcome === "success" ? "success-light" : "warning-light"}>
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
      // 与抽屉「供应材料 N 种」同口径：近 5 年发票材料优先，其次档案登记。
      id: "materials",
      accessorFn: (event) =>
        supplierMaterialList(
          event.supplier?.materials,
          event.supplier?.yearMaterials
        ).items.join("、") || "—",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => {
        const materials =
          supplierMaterialList(
            row.original.supplier?.materials,
            row.original.supplier?.yearMaterials
          ).items.join("、") || "—"
        return (
          <span
            className="text-muted-foreground line-clamp-2 text-xs leading-4"
            title={materials}
          >
            {materials}
          </span>
        )
      },
      size: 156,
      enableSorting: false,
      meta: {
        headerTitle: "供应材料",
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
