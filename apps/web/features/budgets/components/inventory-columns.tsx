import { type Column as TanStackColumn, type ColumnDef } from "@tanstack/react-table"
import { cn } from "cn"

import { Badge, type BadgeProps } from "@/components/reui/badge"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"

import { type GridRow } from "./budget-rows"
import { type InvFields } from "./inventory-lines-stub"
import { CAP_TRUNCATE } from "./value-faces"

/**
 * 库存表 7 列，每个字段独立一列（老板 2026-11-28 明确：不用 `/` 合并）：
 *   物料名称 / 规格 / 现存量 / 安全库存 / 缺口 / 最小生产量 / 状态
 *
 * 版式语言沿用 ReUI（Badge / 12px / 24px 数字），不引入新样式；
 * 财务 demo 的 COLUMNS 一行不动，库存页只用这一套。
 */
export type Column = ColumnDef<DataGridFeatures, GridRow>

const COUNT = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 })
const tons = (value: number) => `${COUNT.format(value)} 吨`

/**
 * 两个库存页（材料 / 产品）共用一套列宽：固定列一律 112px，只让 name
 * 作为唯一 autoSize 列吸收余量。1920 下收窄过宽的名称列（850→722 /
 * 946→834）、给中间数值与状态列留足呼吸；不加 maxSize，末列仍贴齐右缘。
 * 代价：1133 横屏固定列总宽增加，横滑由 137/41 增至 265/153px。
 */
export const INVENTORY_SIZES = {
  name: 200,
  spec: 112,
  lot: 112,
  qty: 112,
  safety: 112,
  pending: 112,
  outQty: 112,
  gap: 112,
  batch: 112,
  status: 112,
}

type HeaderColumn = TanStackColumn<DataGridFeatures, GridRow, unknown>

/** 数字列表头：上下箭头压在数字右缘的脊线上（复用 ReUI 的排序表头）。 */
function EndTitle({ column }: { column: HeaderColumn }) {
  return (
    <div className="-me-2 flex min-w-0 flex-1 justify-end">
      <DataGridColumnHeader column={column} />
    </div>
  )
}

/** 状态列表头：标题与排序箭头整体居中，与居中的 Badge 同一条中轴。 */
function CenterTitle({ column }: { column: HeaderColumn }) {
  return (
    <div className="-me-2 flex min-w-0 flex-1 justify-center">
      <DataGridColumnHeader column={column} />
    </div>
  )
}

const STATUS: Record<
  InvFields["status"],
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  out: { label: "缺货", variant: "destructive-light" },
  low: { label: "低于安全", variant: "destructive-light" },
  warn: { label: "接近安全", variant: "warning-light" },
  watch: { label: "偏低关注", variant: "info-light" },
  ok: { label: "充足", variant: "success-light" },
  na: { label: "未设安全", variant: "secondary" },
}

/**
 * 0 值的弱化呈现（用户 2026-12-09 选 1）：满屏加粗「0 吨」把有值的行淹没，
 * 扫不出哪些有数据。0 统一淡灰「—」、右对齐、tabular-nums——与到货待检列
 * 同一套样式；有值的仍加粗深色跳出来。数据口径没变（0 还是 0，仅显示弱化）。
 */
function MutedZero() {
  return (
    <div className="flex h-full w-full items-center justify-end text-sm tabular-nums text-muted-foreground">
      —
    </div>
  )
}

/**
 * 是否显示为「0 吨」——含真 0 和被 maximumFractionDigits:1 舍成 0 的极小值
 * （实测有 outQty=0.04 之类仍显示加粗「0 吨」，一样扎眼，一并弱化）。
 */
function isShownAsZero(value: number) {
  return tons(value) === "0 吨"
}

/** 普通数字列：前景色，右对齐。td 自身是 inline，须 flex 容器才能让 justify-end 生效。 */
function figure(value: number) {
  if (isShownAsZero(value)) return <MutedZero />
  return (
    <div className="flex h-full w-full items-center justify-end text-sm tabular-nums">
      <strong className="font-medium text-foreground">{tons(value)}</strong>
    </div>
  )
}

/** 缺口列：原版 Over/Under 的语言——非 0 时整格极淡红底，0 时弱化成「—」。 */
function GapFigure({ value }: { value: number }) {
  if (isShownAsZero(value)) return <MutedZero />
  return (
    <div className="flex h-full w-full items-center justify-end text-sm tabular-nums">
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-destructive/8 dark:bg-destructive/15"
      />
      <strong className="relative font-medium text-destructive-foreground">
        {tons(value)}
      </strong>
    </div>
  )
}

/**
 * 库存表列定义。batch 表头按页面切换：产品=最小生产量，材料=经济批量。
 *
 * `hidden` 按列 id 裁掉某些列：产品库存不显示「批号」和「到货待检」——
 * 成品按批号出货但库存表上不按批号看，到货待检属于原材料的入库流程。
 * 两个页面共用这一份定义，所以由调用方传要藏哪些，而不是复制两套列。
 */
export function inventoryColumns(
  batchTitle = "最小生产量",
  hidden: readonly string[] = []
): Column[] {
  const columns: Column[] = [
  {
    accessorFn: (row) => row.label,
    id: "name",
    header: ({ column }) => (
      <div className="-ms-px flex min-w-0 flex-1">
        <DataGridColumnHeader column={column} />
      </div>
    ),
    cell: ({ row }) => (
      <span className="-ms-2 flex h-7 w-full min-w-0 flex-1 items-center gap-2">
        <span
          aria-hidden="true"
          className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground"
        >
          {(row.original.inv?.category || row.original.label).slice(0, 1)}
        </span>
        <span className="min-w-0 flex-1 truncate text-start text-sm text-foreground">
          {row.original.label}
        </span>
      </span>
    ),
    sortDescFirst: false,
    minSize: INVENTORY_SIZES.name,
    size: INVENTORY_SIZES.name,
    meta: {
      headerTitle: "物料名称",
      // 照 margin 原表（columns.tsx）的 schedule 模式：name 列是唯一的
      // meta.autoSize 吸收列——ReUI 的 live preview 保证 hydrate 重排不跳
      // （data-grid-table.tsx "so nothing jumps"），余量全由它吸收。
      autoSize: true,
    },
  },
  {
    accessorFn: (row) => row.inv?.spec ?? "",
    id: "spec",
    header: ({ column }) => (
      <div className="-ms-px flex min-w-0 flex-1">
        <DataGridColumnHeader column={column} />
      </div>
    ),
    cell: ({ row }) => (
      <span className={cn("block text-muted-foreground", CAP_TRUNCATE)}>
        {row.original.inv?.spec}
      </span>
    ),
    sortDescFirst: false,
    size: INVENTORY_SIZES.spec,
    meta: { headerTitle: "规格" },
  },
  {
    accessorFn: (row) => row.inv?.qty ?? 0,
    id: "qty",
    header: EndTitle,
    cell: ({ row }) => {
      const inv = row.original.inv
      if (!inv) return null
      // 0 值弱化：不着色、显「—」，直接退成背景，不让满屏 0 抢占视线。
      // 用显示值判断，覆盖被舍成「0 吨」的极小值。
      if (isShownAsZero(inv.qty)) return <MutedZero />
      // 只给现存量这一格着色：不足/预警为黄，充足为绿，无数据不着色。
      const tint =
        inv.status === "ok"
          ? "bg-success/15"
          : inv.status === "out" ||
              inv.status === "low" ||
              inv.status === "warn" ||
              inv.status === "watch"
            ? "bg-warning/15"
            : ""
      return (
        <div className="flex h-full w-full items-center justify-end">
          {tint ? (
            <span aria-hidden="true" className={cn("absolute inset-0", tint)} />
          ) : null}
          <div className="relative">{figure(inv.qty)}</div>
        </div>
      )
    },
    sortDescFirst: false,
    size: INVENTORY_SIZES.qty,
    meta: {
      headerTitle: "现存量",
      headerClassName: "text-end",
      cellClassName: "text-end relative",
    },
  },
  {
    accessorFn: (row) => row.inv?.safety ?? 0,
    id: "safety",
    header: EndTitle,
    cell: ({ row }) =>
      row.original.inv ? figure(row.original.inv.safety) : null,
    sortDescFirst: false,
    size: INVENTORY_SIZES.safety,
    meta: { headerTitle: "安全库存", headerClassName: "text-end", cellClassName: "text-end" },
  },
  {
    accessorFn: (row) => row.inv?.gap ?? 0,
    id: "gap",
    header: EndTitle,
    cell: ({ row }) =>
      row.original.inv ? <GapFigure value={row.original.inv.gap} /> : null,
    sortDescFirst: false,
    size: INVENTORY_SIZES.gap,
    meta: { headerTitle: "缺口", headerClassName: "text-end", cellClassName: "text-end relative" },
  },
  {
    accessorFn: (row) => row.inv?.batch ?? 0,
    id: "batch",
    header: EndTitle,
    cell: ({ row }) =>
      row.original.inv ? figure(row.original.inv.batch) : null,
    sortDescFirst: false,
    size: INVENTORY_SIZES.batch,
    meta: { headerTitle: batchTitle, headerClassName: "text-end", cellClassName: "text-end" },
  },
  {
    accessorFn: (row) => row.inv?.pendingTotal ?? 0,
    id: "pending",
    header: EndTitle,
    cell: ({ row }) => {
      const inv = row.original.inv
      if (!inv) return null
      // 到货待检数量 = 该物料所有有效批号净额之和（加总单值），不用「、」拼接。
      // 与其他数值列同走 figure()：带「吨」、0 值弱化成「—」。
      return figure(inv.pendingTotal ?? 0)
    },
    sortDescFirst: false,
    size: INVENTORY_SIZES.pending,
    meta: { headerTitle: "到货待检", headerClassName: "text-end", cellClassName: "text-end" },
  },
  {
    accessorFn: (row) => row.inv?.lot ?? "",
    id: "lot",
    header: ({ column }) => (
      <div className="-ms-px flex min-w-0 flex-1">
        <DataGridColumnHeader column={column} />
      </div>
    ),
    cell: ({ row }) => (
      <span className={cn("block text-muted-foreground tabular-nums", CAP_TRUNCATE)}>
        {row.original.inv?.lot}
      </span>
    ),
    sortDescFirst: false,
    size: INVENTORY_SIZES.lot,
    meta: { headerTitle: "批号" },
  },
  {
    accessorFn: (row) => row.inv?.outQty ?? 0,
    id: "outQty",
    header: EndTitle,
    cell: ({ row }) =>
      row.original.inv ? figure(row.original.inv.outQty) : null,
    sortDescFirst: false,
    size: INVENTORY_SIZES.outQty,
    meta: { headerTitle: "出库数量", headerClassName: "text-end", cellClassName: "text-end" },
  },
  {
    // 必须有 accessorFn：没有 accessor 的 display column，TanStack 的
    // getCanSort() 恒 false（菜单里不出现排序项、aria-sort 也不写）。
    accessorFn: (row) => row.inv?.status ?? "",
    id: "status",
    // 照质量明细表：走 DataGridColumnHeader 才有排序菜单与 hover 高光
    // （纯字符串 header 会退化成无按钮的 th）。箭头保留——排序走服务端。
    header: CenterTitle,
    cell: ({ row }) => {
      const status = row.original.inv?.status
      if (!status) return null
      const s = STATUS[status]
      return (
        <div className="flex h-full w-full items-center justify-center">
          <Badge variant={s.variant} className="tabular-nums">
            {s.label}
          </Badge>
        </div>
      )
    },
    enableSorting: true,
    size: INVENTORY_SIZES.status,
    meta: { headerTitle: "状态" },
  },
  ]

  // 照 margin 原表的字段排列收尾（columns.tsx 的 money 模式）：除 name 吸收
  // 列外，所有列固定宽、禁缩放——列边界从此不随 fill 注入/窗口变化而挪。
  const fixed = columns.map((column) =>
    column.id === "name" ? column : { ...column, enableResizing: false }
  )

  if (hidden.length === 0) return fixed
  return fixed.filter((column) => !hidden.includes(String(column.id)))
}
