"use client"

import { Badge } from "@/components/reui/badge"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import {
  DataGridTableRowSelect,
  DataGridTableRowSelectAll,
} from "@/components/reui/data-grid/data-grid-table"
import { type ColumnDef, type Row } from "@tanstack/react-table"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { IconPlaceholder } from "./icon-placeholder"

import {
  statusLabel,
  statusVariant,
  type LedgerRow,
} from "./data"

// ── Cells ──

function StandardCell({ row }: { row: LedgerRow }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="bg-muted ring-border/60 relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md ring-1">
        <IconPlaceholder
          lucide="FileTextIcon"
          tabler="IconFileText"
          hugeicons="File02Icon"
          phosphor="FileTextIcon"
          remixicon="RiFileTextLine"
          className="text-muted-foreground size-4"
          aria-hidden="true"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-foreground truncate text-sm font-medium">
          {row.name}
        </span>
        <span className="text-muted-foreground inline-flex min-w-0 items-center gap-1.5 truncate text-xs">
          <span className="truncate font-mono">{row.sku}</span>
        </span>
      </div>
    </div>
  )
}

function CategoryCell({ row }: { row: LedgerRow }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-foreground inline-flex min-w-0 items-center gap-1.5 truncate text-sm">
        <IconPlaceholder
          lucide="LayersIcon"
          tabler="IconLayers"
          hugeicons="Layers01Icon"
          phosphor="LayersIcon"
          remixicon="RiStackLine"
          className="text-muted-foreground size-3.5 shrink-0"
          aria-hidden="true"
        />
        <span className="truncate">{row.category}</span>
      </span>
      <span className="text-muted-foreground truncate text-xs">
        {row.subcategory}
      </span>
    </div>
  )
}

function TextCell({
  value,
  muted,
  truncate,
}: {
  value: string
  muted?: boolean
  /** 长文本才需要 block+truncate；短值（日期）用 inline，否则列内边距会把它挤掉。 */
  truncate?: boolean
}) {
  return (
    <span
      className={
        (muted ? "text-muted-foreground " : "text-foreground ") +
        (truncate ? "block w-full truncate " : "whitespace-nowrap ") +
        "text-sm"
      }
      title={value}
    >
      {value || "—"}
    </span>
  )
}

function StatusCell({ status }: { status: LedgerRow["status"] }) {
  return (
    <Badge variant={statusVariant[status]} className="font-medium">
      {statusLabel[status]}
    </Badge>
  )
}

function LedgerActionsCell({
  row,
  onView,
}: {
  row: Row<DataGridFeatures, LedgerRow>
  onView: (item: LedgerRow) => void
}) {
  const item = row.original
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`查看 ${item.name} 的操作`}
            // 行有 onRowClick 跳详情；trigger 点击不能冒泡触发跳转。
            onClick={(event) => event.stopPropagation()}
          />
        }
      >
        <IconPlaceholder
          lucide="MoreHorizontalIcon"
          tabler="IconDots"
          hugeicons="MoreHorizontalCircle01Icon"
          phosphor="DotsThreeIcon"
          remixicon="RiMoreLine"
          className="size-4"
          aria-hidden="true"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => onView(item)}>
            <IconPlaceholder
              lucide="EyeIcon"
              tabler="IconEye"
              hugeicons="ViewIcon"
              phosphor="EyeIcon"
              remixicon="RiEyeLine"
              className="size-4"
              aria-hidden="true"
            />
            查看标准详情
          </DropdownMenuItem>
          {item.docId ? (
            <DropdownMenuItem
              onClick={() => onView(item)}
            >
              <IconPlaceholder
                lucide="FileTextIcon"
                tabler="IconFileText"
                hugeicons="File02Icon"
                phosphor="FileTextIcon"
                remixicon="RiFileTextLine"
                className="size-4"
                aria-hidden="true"
              />
              查看原件 PDF
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              void navigator.clipboard?.writeText(item.sku)
            }}
          >
            <IconPlaceholder
              lucide="CopyIcon"
              tabler="IconCopy"
              hugeicons="Copy01Icon"
              phosphor="CopyIcon"
              remixicon="RiFileCopyLine"
              className="size-4"
              aria-hidden="true"
            />
            复制标准编号
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// ── Columns ──

export function createLedgerColumns({
  onView,
}: {
  onView: (item: LedgerRow) => void
}): ColumnDef<DataGridFeatures, LedgerRow>[] {
  return [
    {
      accessorKey: "id",
      id: "select",
      header: () => <DataGridTableRowSelectAll />,
      cell: ({ row }) => <DataGridTableRowSelect row={row} />,
      enableSorting: false,
      enableResizing: false,
      enableHiding: false,
      size: 36,
      meta: {
        headerClassName: "ps-(--frame-panel-px)",
        cellClassName: "ps-(--frame-panel-px)",
      },
    },
    {
      accessorFn: (row) => row.name,
      id: "standard",
      header: ({ column }) => (
        <DataGridColumnHeader title="材料 / 标准编号" column={column} />
      ),
      cell: ({ row }) => <StandardCell row={row.original} />,
      // 材料名最长 12 字、标准号最长 17 字符（Q/DGS B 528-2025），
      // 这列优先保宽度；宽屏余量仍由 autoSize 吸收。
      minSize: 200,
      enableSorting: true,
      enableHiding: false,
      meta: { autoSize: true },
    },
    {
      accessorFn: (row) => row.category,
      id: "category",
      header: ({ column }) => (
        <DataGridColumnHeader title="分类 / 类别" column={column} />
      ),
      cell: ({ row }) => <CategoryCell row={row.original} />,
      size: 82,
      enableSorting: true,
    },
    {
      accessorFn: (row) => row.grade,
      id: "grade",
      header: ({ column }) => (
        <DataGridColumnHeader title="登记牌号" column={column} />
      ),
      cell: ({ row }) => <TextCell value={row.original.grade} truncate />,
      size: 72,
      enableSorting: true,
    },
    {
      accessorFn: (row) => row.effectiveDate,
      id: "effectiveDate",
      header: ({ column }) => (
        <DataGridColumnHeader title="生效日期" column={column} />
      ),
      cell: ({ row }) => <TextCell value={row.original.effectiveDate} muted />,
      size: 92,
      enableSorting: true,
    },
    {
      accessorFn: (row) => row.updatedAt,
      id: "updatedAt",
      header: ({ column }) => (
        <DataGridColumnHeader title="更新日期" column={column} />
      ),
      cell: ({ row }) => <TextCell value={row.original.updatedAt} />,
      size: 100,
      enableSorting: true,
    },
    {
      accessorFn: (row) => row.status,
      id: "status",
      header: ({ column }) => (
        <DataGridColumnHeader title="状态" column={column} />
      ),
      cell: ({ row }) => <StatusCell status={row.original.status} />,
      size: 64,
      enableSorting: true,
    },
    {
      id: "actions",
      header: () => null,
      cell: ({ row }) => <LedgerActionsCell row={row} onView={onView} />,
      size: 38,
      enableSorting: false,
      enableResizing: false,
      meta: {
        headerClassName: "pr-(--frame-panel-px)",
        cellClassName: "pr-(--frame-panel-px)",
      },
    },
  ]
}
