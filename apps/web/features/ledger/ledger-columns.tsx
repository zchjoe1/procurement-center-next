"use client"

import type { ColumnDef } from "@tanstack/react-table"

import { Badge } from "@/components/reui/badge"
import type { DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { Button } from "@/components/ui/button"

import type { ContractRow, InvoiceRow } from "@/lib/ledger-data"

import {
  CONTRACT_STATUS_VARIANT,
  INVOICE_STATUS_VARIANT,
} from "./ledger-status-style"

/** 分 → 「¥1,234,567.89」。红冲票是负数，保留负号。 */
export function formatYuan(cents: number) {
  const yuan = (cents ?? 0) / 100
  const text = Math.abs(yuan).toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return `${yuan < 0 ? "-" : ""}¥${text}`
}

/** 只有日：NC 给的是「2026-11-27 13:37:02」，列里带时间会换行。 */
function dayOf(value: string) {
  return String(value ?? "").slice(0, 10) || "—"
}

function ContractStatus({ row }: { row: ContractRow }) {
  return (
    <Badge variant={CONTRACT_STATUS_VARIANT[row.statusCode] ?? "outline"}>
      {row.status}
    </Badge>
  )
}

function InvoiceStatus({ row }: { row: InvoiceRow }) {
  return (
    <Badge variant={INVOICE_STATUS_VARIANT[row.statusCode] ?? "outline"}>
      {row.status}
    </Badge>
  )
}

/**
 * 归档：有原件就是「已归档 N」，否则「未归档」。
 * 整格可点 → 打开附件弹窗（查看 / 上传 / 删除）；邮件凭证来源尚未接入。
 */
function ArchiveCell({ count, onOpen }: { count: number; onOpen?: () => void }) {
  if (!count) {
    return (
      <Button
        variant="ghost"
        type="button"
        onClick={onOpen}
        disabled={!onOpen}
        title="查看或上传附件"
        className="inline-block h-auto shrink cursor-pointer rounded-none border-0 bg-transparent p-0 text-xs font-normal text-muted-foreground underline-offset-4 hover:bg-transparent hover:text-foreground hover:underline disabled:pointer-events-auto disabled:cursor-default disabled:opacity-100 disabled:no-underline active:not-aria-[haspopup]:translate-y-0"
      >
        未归档
      </Button>
    )
  }
  return (
    <Button
      variant="ghost"
      type="button"
      onClick={onOpen}
      disabled={!onOpen}
      title="查看附件"
      className="inline-block h-auto shrink cursor-pointer rounded-none border-0 bg-transparent p-0 font-normal hover:bg-transparent disabled:pointer-events-auto disabled:cursor-default disabled:opacity-100 active:not-aria-[haspopup]:translate-y-0"
    >
      <Badge variant="success-light">
        已归档{count > 1 ? ` ${count}` : ""}
      </Badge>
    </Button>
  )
}

const moneyCell = (cents: number) => (
  <span className="block text-right tabular-nums">{formatYuan(cents)}</span>
)

export function createContractColumns(options?: {
  onArchive?: (row: ContractRow) => void
}): ColumnDef<
  DataGridFeatures,
  ContractRow
>[] {
  return [
    {
      id: "makedate",
      accessorKey: "makedate",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} title="签订日" />
      ),
      size: 112,
      minSize: 100,
      cell: ({ row }) => (
        <span className="block truncate tabular-nums">
          {dayOf(row.original.makedate)}
        </span>
      ),
    },
    {
      id: "vendorName",
      accessorKey: "vendorName",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} title="供应商" />
      ),
      size: 220,
      minSize: 160,
      meta: { autoSize: true },
      cell: ({ row }) => (
        <span className="block min-w-0 truncate font-medium">
          {row.original.vendorName || "—"}
        </span>
      ),
    },
    {
      id: "name",
      accessorKey: "name",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} title="合同名称" />
      ),
      size: 190,
      minSize: 130,
      meta: { cellClassName: "max-w-[240px]", headerClassName: "max-w-[240px]" },
      cell: ({ row }) => (
        <span className="text-muted-foreground block min-w-0 truncate">
          {row.original.name || "—"}
        </span>
      ),
    },
    {
      id: "amount",
      accessorKey: "amountCents",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} title="价税合计" />
      ),
      size: 136,
      minSize: 120,
      meta: { cellClassName: "text-right", headerClassName: "justify-end" },
      cell: ({ row }) => moneyCell(row.original.amountCents),
    },
    {
      id: "payProtocol",
      accessorKey: "payProtocol",
      header: "付款协议",
      enableSorting: false,
      size: 150,
      minSize: 120,
      cell: ({ row }) => (
        <span
          className="text-muted-foreground block min-w-0 truncate"
          title={row.original.payTerm || undefined}
        >
          {row.original.payProtocol || "—"}
        </span>
      ),
    },
    {
      id: "buyMethod",
      accessorKey: "buyMethod",
      header: "采购方式",
      size: 150,
      minSize: 120,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground block min-w-0 truncate">
          {row.original.buyMethod || "—"}
        </span>
      ),
    },
    {
      id: "status",
      accessorKey: "statusCode",
      header: ({ column }) => <DataGridColumnHeader column={column} title="状态" />,
      size: 104,
      minSize: 96,
      cell: ({ row }) => <ContractStatus row={row.original} />,
    },
    {
      id: "archive",
      accessorKey: "attCount",
      header: "归档",
      size: 104,
      minSize: 96,
      enableSorting: false,
      cell: ({ row }) => (
        <ArchiveCell
          count={row.original.attCount}
          onOpen={options?.onArchive ? () => options.onArchive?.(row.original) : undefined}
        />
      ),
    },
  ]
}

export function createInvoiceColumns(options?: {
  onArchive?: (row: InvoiceRow) => void
}): ColumnDef<
  DataGridFeatures,
  InvoiceRow
>[] {
  return [
    {
      id: "billdate",
      accessorKey: "billdate",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} title="开票日" />
      ),
      size: 112,
      minSize: 100,
      cell: ({ row }) => (
        <span className="block truncate tabular-nums">
          {dayOf(row.original.billdate)}
        </span>
      ),
    },
    {
      id: "supplierName",
      accessorKey: "supplierName",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} title="供应商" />
      ),
      size: 220,
      minSize: 160,
      meta: { autoSize: true },
      cell: ({ row }) => (
        <span className="block min-w-0 truncate font-medium">
          {row.original.supplierName || "—"}
        </span>
      ),
    },
    {
      id: "billcode",
      accessorKey: "billcode",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} title="发票单号" />
      ),
      size: 160,
      minSize: 130,
      cell: ({ row }) => (
        <span className="block min-w-0 truncate tabular-nums">
          {row.original.billcode || "—"}
        </span>
      ),
    },
    {
      id: "amount",
      accessorKey: "amountCents",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} title="价税合计" />
      ),
      size: 136,
      minSize: 120,
      meta: { cellClassName: "text-right", headerClassName: "justify-end" },
      cell: ({ row }) => moneyCell(row.original.amountCents),
    },
    {
      id: "bizName",
      accessorKey: "bizName",
      header: "业务员",
      enableSorting: false,
      size: 110,
      minSize: 96,
      cell: ({ row }) => (
        <span className="text-muted-foreground block min-w-0 truncate">
          {row.original.bizName || "—"}
        </span>
      ),
    },
    {
      id: "buyMethod",
      accessorKey: "buyMethod",
      header: "采购方式",
      size: 150,
      minSize: 120,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground block min-w-0 truncate">
          {row.original.buyMethod || "—"}
        </span>
      ),
    },
    {
      id: "status",
      accessorKey: "statusCode",
      header: ({ column }) => <DataGridColumnHeader column={column} title="状态" />,
      size: 104,
      minSize: 96,
      cell: ({ row }) => <InvoiceStatus row={row.original} />,
    },
    {
      id: "archive",
      accessorKey: "attCount",
      header: "归档",
      size: 104,
      minSize: 96,
      enableSorting: false,
      cell: ({ row }) => (
        <ArchiveCell
          count={row.original.attCount}
          onOpen={options?.onArchive ? () => options.onArchive?.(row.original) : undefined}
        />
      ),
    },
  ]
}
