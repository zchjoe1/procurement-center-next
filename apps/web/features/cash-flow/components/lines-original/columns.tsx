"use client"

import Link from "next/link"

import { verdictBadge } from "@/components/blocks/solution-agents-3/components/data"
import { Badge } from "@/components/reui/badge"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { type ColumnDef } from "@tanstack/react-table"
import { cn } from "cn"

import {
  FINANCE_MONTHS,
  getFinanceDisplayValue,
  type FinanceTableRow,
  type FinanceView,
} from "./data"
import {
} from "lucide-react"

/** 对照实验：把原版月份列表头换成正式表的中文字段名（数据仍是原版 demo）。 */
const LABEL_FIELDS = ["物料名称", "产地", "规格", "检验日期", "状态"]

/** 对照实验：六列中文表头对应的真实检测字段 cell（不改表头，只改显示内容）。 */
function QualityFieldCell({ row, index }: { row: FinanceTableRow; index: number }) {
  const d = (row.line as unknown as { detail?: { origin: string; spec: string; date: string; status: string } }).detail
  const value =
    index === 0 ? row.line.label :
    index === 1 ? d?.origin ?? "—" :
    index === 2 ? d?.spec ?? "—" :
    index === 3 ? d?.date ?? "—" :
    index === 4 ? d?.status ?? "—" : "—"
  // 状态列沿用明细页的判定色（合格绿 / 不合格红 / 检测中蓝 / 让步黄），
  // 其余四列保持纯文本 —— 只换这一列的呈现，不动数据与口径。
  if (index === 4 && d?.status) {
    const badge = verdictBadge(d.status)
    return (
      <Badge variant={badge.variant} className="font-medium">
        {badge.label}
      </Badge>
    )
  }
  return <span className="block w-full truncate text-sm tabular-nums">{value}</span>
}

export function createTreasuryColumns({
  view,
  visibleMonthKeys,
  isExpanded: _isExpanded,
  onToggleExpanded: _onToggleExpanded,
  onViewLine: _onViewLine,
  editLineOf: _editLineOf,
}: {
  view: FinanceView
  visibleMonthKeys: string[]
  isExpanded: (lineId: string) => boolean
  onToggleExpanded: (lineId: string) => void
  /** Opens a line item's sheet from its name. */
  onViewLine: (lineId: string) => void
  /** Opens a line's form from its row; null where the line is worked out. */
  editLineOf: (lineId: string) => (() => void) | null
}): ColumnDef<DataGridFeatures, FinanceTableRow>[] {
  const visibleMonths = FINANCE_MONTHS.filter((month) =>
    visibleMonthKeys.includes(month.key)
  )

  // 对照实验：月份列借来当检测字段列，数量与 LABEL_FIELDS 对齐（含规格共 5 列）。
  const shownMonths = visibleMonths.slice(0, LABEL_FIELDS.length)
  const monthColumns: ColumnDef<DataGridFeatures, FinanceTableRow>[] =
    shownMonths.map((month, index) => {
      const isLatestVisibleMonth = index === shownMonths.length - 1

      return {
        accessorFn: (row) => getFinanceDisplayValue(row.line, month.key, view),
        // index 0 是「物料名称」列，也是唯一的 meta.autoSize 吸收列。
        // 用固定 id（而非动态的 month.key），PREFILL 才能像库存页的 name
        // 那样写死 data-col-id / --col-*-size，SSR 帧就把余量给对列。
        id: index === 0 ? "material" : month.key,
        header: ({ column }) => (
          <DataGridColumnHeader
            title={LABEL_FIELDS[index] ?? month.label}
            column={column}
            className="w-full justify-start text-left"
          />
        ),
        // 物料名称是唯一点击入口：跳检测明细整页（样式照正式表 MaterialCell）。
        cell: ({ row }) => {
          const entrust = (
            row.original.line as unknown as { detail?: { entrust?: string } }
          ).detail?.entrust
          if (index === 0 && entrust) {
            return (
              <Link
                href={`/analysis/quality/entrust/${encodeURIComponent(entrust)}`}
                prefetch={false}
                className="block w-full min-w-0 cursor-pointer truncate rounded-sm text-left underline-offset-4 transition-colors outline-none hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30"
              >
                {row.original.line.label}
              </Link>
            )
          }
          return <QualityFieldCell row={row.original} index={index} />
        },
        // 六列总宽压到 656px，1024 窄屏也不用左右拖。产地/规格实测最长才
        // 10 字符，不该按 216/160 白占；宽屏余量仍由物料列 autoSize 吸收。
        size: index === 0 ? 160 : index === 1 ? 88 : index === 2 ? 72 : index === 3 ? 128 : 88,
        enableSorting: false,
        meta: {
          // 容器多出的宽度交给物料名称列（内容最长，不锈钢丝全称要靠它铺开），
          // 委托编号固定、产地/日期/状态保持定宽。
          autoSize: index === 0,
          headerClassName: cn(
            "text-left!",
            isLatestVisibleMonth && "bg-muted/35 pr-(--frame-panel-px)"
          ),
          cellClassName: cn(
            "text-left!",
            isLatestVisibleMonth && "bg-muted/20 pr-(--frame-panel-px)"
          ),
        },
      }
    })

  return [
    {
      accessorFn: (row) => row.line.label,
      id: "line",
      header: ({ column }) => (
        <DataGridColumnHeader title="委托编号" column={column} />
      ),
      cell: ({ row }) => (
        <span className="block w-full truncate text-sm tabular-nums">
          {(row.original.line as unknown as { detail?: { entrust?: string } }).detail?.entrust ?? row.original.line.label}
        </span>
      ),
      enableSorting: false,
      enableHiding: false,
      // 委托编号 120：8 位编号（A63299N1）仍放得下；六列总宽 632px，
      // 六列总宽 656px，让 1024 窄屏一屏看完，宽屏余量全给物料列 autoSize。
      size: 120,
      minSize: 120,
      meta: {
        // 不挂 autoSize：那一列会把容器多出的宽度全部吃进自己（1280→231、
        // 1600→551、1920→871），委托编号只有 6-8 个字符，必须固定 88。
        // The first column starts on the frame header's inset, as the P&L's
        // does, so Line Item and the chevrons sit under the title.
        headerClassName: "ps-(--frame-panel-header-px)",
        cellClassName: "ps-(--frame-panel-header-px)",
      },
    },
    ...monthColumns,
  ]
}
