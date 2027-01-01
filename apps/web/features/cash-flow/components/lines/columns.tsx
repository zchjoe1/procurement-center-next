"use client"

import { Badge, type BadgeProps } from "@/components/reui/badge"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { Button } from "@/components/ui/button"
import { type ColumnDef } from "@tanstack/react-table"
import { cn } from "cn"

import {
  type FinanceTableRow,
  type FinanceView,
  type IFinanceLine,
} from "./data"
import {
  PencilIcon,
} from "lucide-react"

function isDetailRow(
  row: FinanceTableRow
): row is Extract<FinanceTableRow, { kind: "detail" }> {
  return row.kind === "detail"
}

/** 老版检测明细的五个字段：委托编号、物料名称、产地、检验日期、状态/判定。 */
const LINE_DETAILS: Record<
  string,
  { entrust: string; origin: string; date: string; status: string }
> = {
  cash: { entrust: "A68009", origin: "山西", date: "2026-10-15", status: "检测中" },
  burn: { entrust: "A66004", origin: "河北", date: "2026-10-16", status: "待评审" },
  income: { entrust: "A67120", origin: "四川", date: "2026-10-14", status: "已批准" },
  expenses: { entrust: "A67218", origin: "本地", date: "2026-10-13", status: "已批准" },
  funding: { entrust: "A67305", origin: "—", date: "2026-10-12", status: "已批准" },
  collections: { entrust: "A68010", origin: "四川", date: "2026-10-14", status: "已批准" },
  "operating-outflows": { entrust: "A68020", origin: "河北", date: "2026-10-13", status: "已批准" },
  "opening-cash-balance": { entrust: "A68030", origin: "山西", date: "2026-10-15", status: "检测中" },
  "operating-cash-movement": { entrust: "A68040", origin: "河北", date: "2026-10-16", status: "待评审" },
  "treasury-income": { entrust: "A68050", origin: "—", date: "2026-10-12", status: "已批准" },
  subscriptions: { entrust: "A68011", origin: "山西", date: "2026-10-14", status: "已批准" },
  services: { entrust: "A68012", origin: "河北", date: "2026-10-14", status: "待评审" },
  payroll: { entrust: "A68021", origin: "四川", date: "2026-10-13", status: "已批准" },
  vendors: { entrust: "A68022", origin: "本地", date: "2026-10-13", status: "已批准" },
  office: { entrust: "A68023", origin: "本地", date: "2026-10-13", status: "已批准" },
  marketing: { entrust: "A68024", origin: "本地", date: "2026-10-13", status: "已批准" },
  taxes: { entrust: "A68025", origin: "—", date: "2026-10-13", status: "已批准" },
  interest: { entrust: "A68051", origin: "—", date: "2026-10-12", status: "已批准" },
}

function entrustOf(line: IFinanceLine) {
  if (line.detail) return line.detail.entrust
  const known = LINE_DETAILS[line.id]
  if (known) return known.entrust
  const hash = [...line.id].reduce((sum, char) => sum + char.charCodeAt(0), 0)
  return `A${String(hash % 100000).padStart(5, "0")}`
}

function originOf(line: IFinanceLine) {
  return line.detail?.origin ?? LINE_DETAILS[line.id]?.origin ?? "—"
}

function inspectDateOf(line: IFinanceLine) {
  return line.detail?.date ?? LINE_DETAILS[line.id]?.date ?? "—"
}

function EntrustCell({ row }: { row: FinanceTableRow }) {
  return (
    <span className="block truncate text-xs text-muted-foreground tabular-nums">
      {entrustOf(row.line)}
    </span>
  )
}

/**
 * 状态列读流程状态：真实行 detail.status 对已判定批次写的是判定值
 * （合格/不合格），这里归到「已判定」；LIMS「已批准」按原状态显示。
 */
function statusOf(line: IFinanceLine) {
  const status = line.detail?.status ?? LINE_DETAILS[line.id]?.status ?? "检测中"
  if (status === "合格" || status === "不合格" || status === "未判定") {
    return "已判定"
  }
  return status
}

function StatusCell({ row }: { row: FinanceTableRow }) {
  const status = statusOf(row.line)
  const variant =
    status === "检测中" || status === "待评审"
      ? ("secondary" as BadgeProps["variant"])
      : ("success" as BadgeProps["variant"])
  return (
    <div className="flex w-full items-center justify-center">
      <Badge variant={variant}>{status}</Badge>
    </div>
  )
}

function MaterialCell({
  row,
  onView,
  onEdit,
}: {
  row: FinanceTableRow
  onView: () => void
  /** Opens the form straight away; null for a worked-out line. */
  onEdit: (() => void) | null
}) {
  const detail = isDetailRow(row)
  return (
    <div className="flex w-full min-w-0 items-center justify-center gap-2">
      <Button
        variant="ghost"
        type="button"
        data-line-id={row.line.id}
        data-focus-key={`view:${row.line.id}`}
        onClick={onView}
        className={cn(
          "block h-auto min-w-0 shrink cursor-pointer truncate rounded-sm border-0 bg-transparent p-0 text-left font-normal underline-offset-4 transition-colors outline-none hover:bg-transparent hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30 active:not-aria-[haspopup]:translate-y-0",
          detail
            ? "text-sm text-muted-foreground"
            : "text-sm font-semibold text-foreground"
        )}
      >
        {row.line.label}
      </Button>
      {onEdit ? (
        <Button
          variant="ghost"
          type="button"
          aria-label={`编辑 ${row.line.label}`}
          data-focus-key={`edit:${row.line.id}`}
          onClick={onEdit}
          className="-ms-2 inline-flex h-5 w-0 shrink-0 items-center justify-center overflow-hidden rounded-sm border-0 bg-transparent p-0 text-muted-foreground opacity-0 transition-[opacity,background-color,color] duration-150 outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30 in-[tr:focus-within]:ms-0 in-[tr:focus-within]:w-5 in-[tr:focus-within]:opacity-100 in-[tr:hover]:ms-0 in-[tr:hover]:w-5 in-[tr:hover]:opacity-100 pointer-coarse:ms-0 pointer-coarse:w-5 pointer-coarse:opacity-100 active:not-aria-[haspopup]:translate-y-0"
        >
          <PencilIcon className="size-3 shrink-0" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  )
}

export function createTreasuryColumns({
  view,
  visibleMonthKeys,
  onViewLine,
  editLineOf,
}: {
  view: FinanceView
  visibleMonthKeys: string[]
  /** Opens a line item's sheet from its name. */
  onViewLine: (lineId: string) => void
  /** Opens a line's form from its row; null where the line is worked out. */
  editLineOf: (lineId: string) => (() => void) | null
}): ColumnDef<DataGridFeatures, FinanceTableRow>[] {
  // 判定列删除后这两个参数不再参与列定义；签名保留，调用方与测试无需改。
  void view
  void visibleMonthKeys
  const centered = {
    headerClassName: "text-center!",
    cellClassName: "text-center!",
  }

  return [
    {
      accessorFn: (row) => entrustOf(row.line),
      id: "entrust",
      header: ({ column }) => (
        <DataGridColumnHeader
          title="委托编号"
          column={column}
          className="w-full justify-center text-center"
        />
      ),
      cell: ({ row }) => <EntrustCell row={row.original} />,
      enableSorting: false,
      enableHiding: false,
      // 五列合计 1140 铺满：委托 140 / 物料 309 / 产地 309 / 检验 310 / 状态 72。
      size: 140,
      meta: centered,
    },
    {
      accessorFn: (row) => row.line.label,
      id: "material",
      header: ({ column }) => (
        <DataGridColumnHeader
          title="物料名称"
          column={column}
          className="w-full justify-center text-center"
        />
      ),
      cell: ({ row }) => (
        <MaterialCell
          row={row.original}
          onView={() => onViewLine(row.original.line.id)}
          onEdit={editLineOf(row.original.line.id)}
        />
      ),
      enableSorting: false,
      enableHiding: false,
      size: 309,
      meta: centered,
    },
    {
      accessorFn: (row) => originOf(row.line),
      id: "origin",
      header: ({ column }) => (
        <DataGridColumnHeader
          title="产地"
          column={column}
          className="w-full justify-center text-center"
        />
      ),
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {originOf(row.original.line)}
        </span>
      ),
      enableSorting: false,
      size: 309,
      meta: centered,
    },
    {
      accessorFn: (row) => inspectDateOf(row.line),
      id: "date",
      header: ({ column }) => (
        <DataGridColumnHeader
          title="检验日期"
          column={column}
          className="w-full justify-center text-center"
        />
      ),
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {inspectDateOf(row.original.line)}
        </span>
      ),
      enableSorting: false,
      size: 310,
      meta: centered,
    },
    {
      accessorFn: (row) => statusOf(row.line),
      id: "state",
      header: ({ column }) => (
        <DataGridColumnHeader
          title="状态"
          column={column}
          className="w-full justify-center text-center [&_svg]:hidden"
        />
      ),
      cell: ({ row }) => <StatusCell row={row.original} />,
      // 可排序 → 走 Button 分支有 hover 高光；不可 resize → 末列不加 pe-8，
      // 高光铺满 72px 不被吃掉 32px。箭头隐藏，排序仍由服务端处理。
      enableSorting: true,
      enableHiding: false,
      enableResizing: false,
      size: 72,
      meta: centered,
    },
  ]
}
