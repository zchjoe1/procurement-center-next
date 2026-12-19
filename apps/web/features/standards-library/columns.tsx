"use client"

import { Badge } from "@/components/reui/badge"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { type ColumnDef } from "@tanstack/react-table"
import { FileTextIcon } from "lucide-react"

import type { StandardRow } from "@/lib/standards-data"

/** 标准知识库的列：物料名为主键，右到左依次收窄到「更新时间」。 */
export function createStandardColumns(): ColumnDef<
  DataGridFeatures,
  StandardRow
>[] {
  return [
    {
      id: "materialName",
      accessorKey: "materialName",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} title="物料名称" />
      ),
      size: 240,
      minSize: 180,
      // 唯一允许吃掉剩余宽度的列：名字最长，其它列按内容定宽
      meta: { autoSize: true },
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-2">
          <span className="block min-w-0 truncate font-medium">
            {row.original.materialName}
          </span>
          {row.original.docId ? (
            <FileTextIcon
              className="text-muted-foreground size-3.5 shrink-0"
              aria-label="有原件"
            />
          ) : null}
        </div>
      ),
    },
    {
      id: "grade",
      accessorKey: "grade",
      header: ({ column }) => <DataGridColumnHeader column={column} title="牌号" />,
      size: 180,
      minSize: 120,
      // 多牌号并列时原文很长，限宽避免在窄屏把整张表撑宽
      meta: { cellClassName: "max-w-[220px]", headerClassName: "max-w-[220px]" },
      cell: ({ row }) => (
        <span className="text-muted-foreground block min-w-0 truncate">
          {row.original.grade || "—"}
        </span>
      ),
    },
    {
      id: "standardNo",
      accessorKey: "standardNo",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} title="标准编号" />
      ),
      size: 190,
      minSize: 150,
      cell: ({ row }) => (
        <span className="block min-w-0 truncate tabular-nums">
          {row.original.standardNo || "—"}
        </span>
      ),
    },
    {
      id: "category",
      accessorKey: "category",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} title="品类 / 子类" />
      ),
      size: 170,
      minSize: 130,
      cell: ({ row }) => {
        const { category, subcategory } = row.original
        const label = [category, subcategory].filter(Boolean).join(" · ")
        return (
          <span className="text-muted-foreground block min-w-0 truncate">
            {label || "—"}
          </span>
        )
      },
    },
    {
      id: "status",
      accessorKey: "status",
      header: ({ column }) => <DataGridColumnHeader column={column} title="状态" />,
      size: 110,
      minSize: 96,
      cell: ({ row }) => {
        const active = row.original.status !== "superseded"
        return (
          // 废止不再是中性描边：和「生效中」并排时几乎看不出区别，
          // 改用中性警示色，两种状态一眼可分（与四卡里「已废止」同色系）。
          <Badge variant={active ? "success-light" : "warning-light"}>
            {active ? "生效中" : "已废止"}
          </Badge>
        )
      },
    },
    {
      id: "updatedAt",
      accessorKey: "updatedAt",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} title="更新时间" />
      ),
      size: 120,
      minSize: 108,
      cell: ({ row }) => (
        <span className="text-muted-foreground tabular-nums">
          {row.original.updatedAt?.slice(0, 10) || "—"}
        </span>
      ),
    },
  ]
}
