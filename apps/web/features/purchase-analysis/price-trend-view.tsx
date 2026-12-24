"use client"

import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  XAxis,
  YAxis,
} from "recharts"
import {
  BarChart3,
  ChartLine,
  ChartLineIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleDollarSign,
  Eye,
  EyeIcon,
  Gauge,
  PlusIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  TrendingUpIcon,
  WalletIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"

import { useIsMobile } from "@/hooks/use-mobile"

import { Badge, type BadgeProps } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { Sparkline } from "@/components/blocks/solution-inventory-2/inventory-metrics-row"
import { KpiCard } from "@/features/suppliers/kpi-card"
import { Button } from "@/components/ui/button"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Progress } from "@/components/ui/progress"
import { Spinner } from "@/components/ui/spinner"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  HEADER_BAND,
  SHEET_BODY,
  SHEET_FOOTER,
  SHEET_SHELL,
} from "@/components/sheet-chrome"

import type {
  PriceCandidate,
  PriceDrill,
  PriceTrendData,
  PriceTrendGran,
  PriceWatchRow,
} from "@/lib/price-trend"

import { MobileWatchCards } from "./mobile-watch-cards"

/**
 * 采购分析 · 价格趋势（设计稿 v3 落地）。
 *
 * 版式照 design-1219/source-v2-native/price-sheet-mock.tsx：四卡概览 → 综合指数 +
 * 品类指数 → 重点材料盯盘。点盯盘行从右侧滑出 house sheet 下钻（近 12 月量价走势 +
 * 成本明细 + 上下材料切换）。页签已挪到顶栏 ProcurementTabs，这里不再画页签。
 *
 * ⛔ 配色只用 ReUI 模板原值：chart-36 的 indigo-500/400 主色 + slate-300/600 基线
 *    （SERIES_THEME / SWATCHES，明暗双值写进 ChartConfig.theme）；Progress 指示条
 *    按 chart-27 用法着色（BAR_TONE）。不写 hex。
 * ⛔ 盯盘默认 = 近期采购额 Top 8（服务端算好）；清单存 app_setting
 *    （price_trend_watchlist）。卡头搜索框可查任意指数样本材料（不写清单，走
 *    /api/price-trend/material 按需取数）；管理员可把查询到的材料加入/移出盯盘。
 */

const SERIES_THEME = {
  primary: {
    light: "var(--color-indigo-500)",
    dark: "var(--color-indigo-400)",
  },
  baseline: {
    light: "var(--color-slate-300)",
    dark: "var(--color-slate-600)",
  },
} as const

const SWATCHES = {
  primary: "bg-indigo-500 dark:bg-indigo-400",
  baseline: "bg-slate-300 dark:bg-slate-600",
} as const

const BAR_TONE = {
  primary: "[&_[data-slot=progress-indicator]]:bg-(--color-indigo-500)",
  high: "[&_[data-slot=progress-indicator]]:bg-warning",
  low: "[&_[data-slot=progress-indicator]]:bg-success",
} as const

export type PctBand = "high" | "mid" | "low"

/**
 * 历史分位分档：≥80% 高位（成本压力）、≤20% 低位（成本低位）、其余中位；
 * 无值或非有限数返回 null（样本不足，不参与着色）。
 */
export function pctBand(pct: number | null | undefined): PctBand | null {
  if (pct == null || !Number.isFinite(pct)) return null
  if (pct >= 80) return "high"
  if (pct <= 20) return "low"
  return "mid"
}

/** 分位徽章变体：高位 warning-light、中位 secondary、低位 success-light。 */
const PCT_BADGE: Record<PctBand, "warning-light" | "secondary" | "success-light"> = {
  high: "warning-light",
  mid: "secondary",
  low: "success-light",
}

/** 分位进度条色：高位琥珀、中位保持页面主色 indigo、低位绿。 */
export const PCT_BAR: Record<PctBand, string> = {
  high: BAR_TONE.high,
  mid: BAR_TONE.primary,
  low: BAR_TONE.low,
}

/** 水位刻度上当前值圆点的底色（与条/徽章分档同源）。 */
const PCT_DOT: Record<PctBand, string> = {
  high: "bg-warning",
  mid: "bg-(--color-indigo-500)",
  low: "bg-success",
}

/** house sheet 描述行的点分隔（与 PnL / 控制台抽屉同规格）。 */
function MetaDot() {
  return (
    <span
      aria-hidden="true"
      className="bg-muted-foreground/40 size-1 shrink-0 rounded-full"
    />
  )
}

type PricePolarity = "price" | "flow"

/** 涨跌徽章变体：指数/价格上行 = 成本压力（warning），下行为缓和（success）；数量/金额增长按站内惯例 success。 */
export function polarityVariant(
  value: number | null | undefined,
  polarity: PricePolarity = "price"
): "warning-light" | "success-light" | "secondary" {
  if (value == null || !Number.isFinite(value)) return "secondary"
  if (Math.abs(value) < 0.05) return "secondary"
  const up = value > 0
  if (polarity === "flow") return up ? "success-light" : "warning-light"
  return up ? "warning-light" : "success-light"
}

export function fmtSignedPct(
  value: number | null | undefined,
  digits = 1
): string {
  if (value == null || !Number.isFinite(value)) return "—"
  const rounded = Number(value.toFixed(digits))
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(digits)}%`
}

export function fmtPp(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—"
  const rounded = Number(value.toFixed(1))
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}pp`
}

export function fmtPrice(value: number): string {
  return Math.round(value).toLocaleString("zh-CN")
}

/** 锚定月 YYYY-MM → 「2026 年 8 月」 */
export function fmtYmCn(ym: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(ym.trim())
  if (!m) return ym
  return `${m[1]} 年 ${Number(m[2])} 月`
}

/**
 * 均价折线上必须单独画点的位置：末点 + 邻月缺价（缺月断线后）的端点。
 * 只靠折线的话，像「7 月无成交、8 月重新有价」这种孤立点不会被任何线段经过，
 * 图上会完全消失（但顶部最新均价仍是它）。
 */
export function priceDotIndexes(points: { price: number | null }[]): Set<number> {
  const out = new Set<number>()
  points.forEach((p, i) => {
    if (p.price == null) return
    const prev = points[i - 1]?.price ?? null
    const next = points[i + 1]?.price ?? null
    if (i === points.length - 1 || prev == null || next == null) out.add(i)
  })
  return out
}

/**
 * 价格纵轴宽度：按最长刻度文字估算（12px 字号约 8px/字符 + 余量），
 * 避免 6 位价格（如 350000）被固定 44px 裁掉首位。
 */
export function axisWidthFor(ticks: number[], min = 44): number {
  const longest = ticks.reduce((m, t) => Math.max(m, String(t).length), 0)
  return Math.max(min, longest * 8 + 8)
}

/** 截止月文字：anchorYm「2026-08」→「截至 8 月」；解析失败回退「最新」。 */
export function cutoffLabelOf(ym: string): string {
  const m = /^\d{4}-(\d{2})$/.exec(ym.trim())
  const n = m ? Number(m[1]) : NaN
  return n >= 1 && n <= 12 ? `截至 ${n} 月` : "最新"
}

/** Sparkline 至少要有 2 个点（InventoryMetricsRow 里按 length-1 算步长）。 */
export function sparkOf(values: number[]): number[] {
  if (values.length >= 2) return values
  if (values.length === 1) return [values[0], values[0]]
  return [0, 0]
}

/**
 * 纵轴域 + 刻度：按 1/2/2.5/5 步长对齐，显式给 ticks。
 * 不显式给的话 Recharts 自己按 5 等分切出 3375 / 97.5 这类怪刻度，挤在 44px 轴宽里难读。
 */
export function niceScale(
  values: (number | null)[],
  padRatio = 0.1
): { domain: [number, number]; ticks: number[] } {
  const nums = values.filter((v): v is number => v != null && Number.isFinite(v))
  if (nums.length === 0) return { domain: [0, 100], ticks: [0, 50, 100] }
  const lo = Math.min(...nums)
  const hi = Math.max(...nums)
  const span = Math.max(hi - lo, 1e-9)
  const paddedLo = lo - span * padRatio
  const paddedHi = hi + span * padRatio
  const rawStep = (paddedHi - paddedLo) / 4
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)))
  const norm = rawStep / mag
  const step =
    (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) *
    mag
  const round = (v: number) => Math.round(v * 100) / 100
  const min = round(Math.floor(paddedLo / step) * step)
  const max = round(Math.ceil(paddedHi / step) * step)
  const ticks: number[] = []
  for (let v = min; v <= max + step / 1000 && ticks.length < 12; v += step) {
    ticks.push(round(v))
  }
  return { domain: [min, max], ticks }
}

/** 涨跌徽章：涨 = 琥珀（成本压力），跌 = 绿（成本缓和），缺数据 = 灰「—」。 */
export function PriceDelta({
  value,
  className,
}: {
  value: number | null
  className?: string
}) {
  return (
    <Badge
      variant={polarityVariant(value, "price")}
      radius="full"
      className={className}
    >
      <span className="tabular-nums">{fmtSignedPct(value)}</span>
    </Badge>
  )
}

export type PriceQuery = {
  gran: PriceTrendGran
  basis: "tax" | "net"
  cat: string
}

export function priceTrendHref(q: PriceQuery): string {
  const sp = new URLSearchParams()
  sp.set("view", "price")
  sp.set("gran", q.gran)
  sp.set("basis", q.basis)
  if (q.cat) sp.set("cat", q.cat)
  return `/analysis/procurement?${sp.toString()}`
}

/** 走势图色带与原 InventoryMetricsRow 同源，只换卡壳不换配色。 */
const TREND_STROKE: Record<"info" | "warning" | "success", string> = {
  info: "var(--color-blue-500)",
  warning: "var(--color-amber-500)",
  success: "var(--color-emerald-500)",
}

function KpiRow({
  data,
  granLabel,
}: {
  data: PriceTrendData
  granLabel: string
}) {
  const c = data.composite
  const watchCats = new Set(data.watch.rows.map((r) => r.category)).size
  const cards: {
    id: string
    title: string
    label: string
    value: string
    delta: string
    deltaVariant: BadgeProps["variant"]
    detail: string
    tone: "info" | "warning" | "success"
    icon: ReactNode
    sparkline: number[]
    sparkLabel: string
  }[] = [
    {
      id: "index",
      title: "综合价格指数",
      label: `基期 100（${data.prevYear} 年均价）`,
      value: c.last != null ? c.last.toFixed(1) : "—",
      delta: fmtSignedPct(c.mom),
      deltaVariant: polarityVariant(c.mom, "price"),
      detail: `较上${granLabel === "月度" ? "月" : "季"}`,
      tone: "info",
      icon: <ChartLineIcon />,
      sparkline: sparkOf(c.indexSpark),
      sparkLabel: `综合价格指数近 ${granLabel === "月度" ? "12 个月" : "4 季"}走势`,
    },
    {
      id: "yoy",
      title: "同比涨幅",
      label:
        c.prevYearIndex != null
          ? `去年同期 ${c.prevYearIndex.toFixed(1)}`
          : "去年同期 —",
      value: fmtSignedPct(c.yoy),
      delta: fmtPp(c.yoyDeltaPp),
      deltaVariant: polarityVariant(c.yoyDeltaPp, "price"),
      detail: c.yoyTrendText,
      tone: "warning",
      icon: <TrendingUpIcon />,
      sparkline: sparkOf(c.yoySpark),
      sparkLabel: `同比涨幅近 ${granLabel === "月度" ? "12 个月" : "4 季"}走势`,
    },
    {
      id: "watch",
      title: "重点盯盘",
      label: data.watch.custom ? "自选盯盘材料" : "近期采购额 Top 主材",
      value: String(data.watch.rows.length),
      delta: `${watchCats} 大品类`,
      deltaVariant: "secondary",
      detail: `覆盖 ${data.sampleCount} 种材料`,
      tone: "success",
      icon: <EyeIcon />,
      sparkline: sparkOf(data.sampleSpark),
      sparkLabel: "样本材料数近 12 个月走势",
    },
    {
      id: "amount",
      title: "近 12 月采购额",
      label: `样本 ${data.sampleCount} 种材料`,
      value: `${data.spend.amount12Wan.toLocaleString("zh-CN")} 万`,
      delta: fmtSignedPct(data.spend.yoy),
      deltaVariant: polarityVariant(data.spend.yoy, "flow"),
      detail: "较去年",
      tone: "success",
      icon: <WalletIcon />,
      sparkline: sparkOf(data.spend.spark),
      sparkLabel: "近 12 个月采购额走势",
    },
  ]
  return (
    <section
      aria-label="价格趋势概览"
      className="no-scrollbar flex snap-x snap-mandatory scroll-smooth items-stretch gap-4 overflow-x-auto sm:grid sm:grid-cols-2 sm:snap-none lg:grid-cols-4 sm:overflow-visible"
    >
      {cards.map((card) => (
        <KpiCard
          key={card.id}
          className="w-72 shrink-0 snap-start sm:w-full"
          label={card.title}
          icon={card.icon}
          tone={card.tone}
          value={card.value}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <Badge variant={card.deltaVariant} radius="full">
              {card.delta}
            </Badge>
            <span className="truncate">{card.detail}</span>
          </div>
          <Sparkline
            values={card.sparkline}
            color={TREND_STROKE[card.tone]}
            label={card.sparkLabel}
            className="h-9 w-24 shrink-0 self-end opacity-95"
          />
        </KpiCard>
      ))}
    </section>
  )
}

/**
 * 盯盘卡头搜索：按材料名/品类过滤全部指数样本，点结果滑出抽屉查看。
 * 查询不写盯盘清单（普通用户也可用）；管理员可把未盯盘的材料一键加入。
 */
function WatchSearch({
  candidates,
  watchedNames,
  cat,
  isAdmin,
  busy,
  onPick,
  onAdd,
}: {
  candidates: PriceCandidate[]
  watchedNames: Set<string>
  /** 品类筛选值（空 = 全部品类）；候选表已按品类过滤，文案要跟着说清范围 */
  cat: string
  isAdmin: boolean
  busy: string | null
  onPick: (name: string) => void
  onAdd: (name: string) => void
}) {
  const [q, setQ] = useState("")
  const [open, setOpen] = useState(false)
  const [activeIdx, setActiveIdx] = useState(-1)
  const wrapRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  const scope = cat ? `${cat}样本` : "指数样本"
  const hasKw = q.trim().length > 0
  const matched = useMemo(() => {
    const kw = q.trim().toLowerCase()
    if (!kw) return candidates
    return candidates.filter(
      (c) =>
        c.name.toLowerCase().includes(kw) ||
        c.category.toLowerCase().includes(kw)
    )
  }, [candidates, q])
  const list = matched.slice(0, 8)

  const pick = (name: string) => {
    onPick(name)
    setOpen(false)
    setQ("")
    setActiveIdx(-1)
  }

  return (
    <div ref={wrapRef} className="relative max-sm:w-full sm:w-64">
      <InputGroup className="h-7 w-full">
        <InputGroupAddon align="inline-start">
          <SearchIcon />
        </InputGroupAddon>
        <InputGroupInput
          aria-label="查询材料"
          role="combobox"
          aria-expanded={open}
          aria-controls="watch-search-listbox"
          aria-autocomplete="list"
          aria-activedescendant={
            open && activeIdx >= 0 ? `watch-search-opt-${activeIdx}` : undefined
          }
          placeholder="查材料价格，如 萤石"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setOpen(true)
            setActiveIdx(-1)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault()
              setOpen(true)
              setActiveIdx((i) =>
                list.length ? Math.min(list.length - 1, i + 1) : -1
              )
            } else if (e.key === "ArrowUp") {
              e.preventDefault()
              setActiveIdx((i) => Math.max(0, i - 1))
            } else if (e.key === "Enter" && list.length > 0) {
              e.preventDefault()
              pick(list[activeIdx >= 0 ? activeIdx : 0].name)
            }
          }}
        />
      </InputGroup>
      {open ? (
        <div className="bg-popover text-popover-foreground absolute top-full right-0 z-50 mt-1 w-full min-w-72 rounded-lg border p-1 shadow-md">
          {list.length === 0 ? (
            <div className="text-muted-foreground px-2 py-6 text-center text-xs">
              {cat
                ? `当前品类（${cat}）内没有匹配材料`
                : "没有匹配的指数样本材料"}
            </div>
          ) : (
            <>
              <div className="text-muted-foreground flex items-center justify-between gap-2 px-2 py-1.5 text-[11px]">
                <span>
                  {hasKw
                    ? `${scope} · ${matched.length} 种匹配${
                        matched.length > list.length
                          ? ` · 显示前 ${list.length}`
                          : ""
                      }`
                    : `${scope} · 按近期采购额排序`}
                </span>
                <span className="shrink-0">近 12 月采购额</span>
              </div>
              <div
                id="watch-search-listbox"
                role="listbox"
                aria-label="材料查询结果"
                className="max-h-64 overflow-y-auto"
              >
                {list.map((c, i) => {
                  const inWatch = watchedNames.has(c.name)
                  return (
                    <div
                      key={c.name}
                      id={`watch-search-opt-${i}`}
                      role="option"
                      aria-selected={i === activeIdx}
                      onMouseEnter={() => setActiveIdx(i)}
                      className={`group/row flex items-center justify-between gap-2 rounded-md ps-2 pe-1 ${
                        i === activeIdx ? "bg-muted" : "hover:bg-muted"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => pick(c.name)}
                        className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left text-xs"
                      >
                        <span className="truncate font-medium">{c.name}</span>
                        <span className="text-muted-foreground shrink-0">
                          {c.category}
                        </span>
                      </button>
                      {isAdmin && !inWatch ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          disabled={busy != null}
                          aria-label={`把 ${c.name} 加入盯盘`}
                          onClick={() => onAdd(c.name)}
                          className={`shrink-0 transition-opacity group-hover/row:opacity-100 group-focus-within/row:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 motion-reduce:transition-none ${
                            i === activeIdx ? "opacity-100" : "opacity-0"
                          }`}
                        >
                          <PlusIcon />
                          加入盯盘
                        </Button>
                      ) : isAdmin ? (
                        <span className="text-muted-foreground shrink-0 pr-1 text-[11px]">
                          已盯盘
                        </span>
                      ) : null}
                      <span className="text-muted-foreground w-14 shrink-0 text-right text-xs tabular-nums">
                        {c.amount12Wan.toLocaleString("zh-CN")} 万
                      </span>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}

/**
 * 重点材料盯盘下钻抽屉：house sheet 壳层（line-sheet-shared），右侧浮动 31rem。
 * 两种来源共用同一抽屉：
 * - 盯盘材料（watched）：小标「重点材料盯盘」，页脚 ← → 切换 + 序号 + 移出盯盘；
 * - 查询命中的非盯盘材料：小标「材料查询」，页脚提示未加入清单，管理员可「加入盯盘」。
 * 非盯盘材料的下钻数据按需从 /api/price-trend/material 取，加载/失败态在抽屉内展示。
 */
function MaterialDrillSheet({
  drills,
  activeName,
  drill,
  anchorYm,
  category,
  watched,
  loading,
  error,
  onActiveChange,
  onRetry,
  isAdmin,
  busy,
  onRemove,
  onAdd,
}: {
  /** 盯盘清单材料的下钻数据（顺序与盯盘表一致） */
  drills: PriceDrill[]
  activeName: string | null
  /** 当前材料的下钻数据；按需加载中或失败时为 null */
  drill: PriceDrill | null
  /** 数据锚定月 YYYY-MM（各项指标截至该月） */
  anchorYm: string
  /** 数据未到前用候选表里的品类兜底显示 */
  category: string
  watched: boolean
  loading: boolean
  error: boolean
  onActiveChange: (name: string | null) => void
  onRetry: () => void
  isAdmin: boolean
  busy: string | null
  onRemove: (name: string) => void
  onAdd: (name: string) => void
}) {
  const idx = activeName ? drills.findIndex((d) => d.name === activeName) : -1
  const drillConfig = {
    price: { label: "采购均价（元/吨）", theme: SERIES_THEME.primary },
    qty: { label: "采购量（吨）", theme: SERIES_THEME.baseline },
  } satisfies ChartConfig
  const priceScale = useMemo(
    () => niceScale(drill ? drill.points.map((p) => p.price) : []),
    [drill]
  )
  const dotIdx = useMemo(
    () => priceDotIndexes(drill ? drill.points : []),
    [drill]
  )
  const hasGap = drill ? drill.points.some((p) => p.price == null) : false
  const priceAxisWidth = useMemo(
    () => axisWidthFor(priceScale.ticks),
    [priceScale]
  )
  const hasPrev = idx > 0
  const hasNext = idx >= 0 && idx < drills.length - 1

  return (
    <Sheet
      open={activeName != null}
      onOpenChange={(open) => {
        if (!open) onActiveChange(null)
      }}
    >
      <SheetContent side="right" showCloseButton={false} className={SHEET_SHELL}>
        {activeName ? (
          <>
            <div className={HEADER_BAND}>
              <div className="flex h-7 items-center justify-between gap-2">
                <SheetTitle className="min-w-0 flex-1 truncate">
                  {activeName}
                </SheetTitle>
                <SheetClose
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="关闭材料详情"
                      className="shrink-0"
                    >
                      <XIcon />
                    </Button>
                  }
                />
              </div>
              <SheetDescription
                render={<div />}
                className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs"
              >
                <span className="text-foreground">
                  {watched ? "重点材料盯盘" : "材料查询"}
                </span>
                {category ? (
                  <>
                    <MetaDot />
                    <Badge variant="outline" radius="full">
                      {category}
                    </Badge>
                  </>
                ) : null}
                <MetaDot />
                <span>数据截至 {fmtYmCn(anchorYm)}</span>
              </SheetDescription>
            </div>

            {drill ? (
              <>
                <div className={SHEET_BODY}>
                  <div className="flex flex-col gap-5 px-5 py-5">
                    <div className="flex flex-col gap-3">
                      <span className="text-muted-foreground text-xs">
                        最新均价
                    </span>
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-4xl leading-none font-semibold tracking-tight tabular-nums">
                          {fmtPrice(drill.currentPrice)}
                        </span>
                        <span className="text-muted-foreground text-xs">
                          元/吨
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="flex items-center gap-1">
                          <span className="text-muted-foreground text-xs">
                            环比
                          </span>
                          <PriceDelta value={drill.mom} />
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="text-muted-foreground text-xs">
                            同比
                          </span>
                          <PriceDelta value={drill.yoy} />
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={PCT_BADGE[pctBand(drill.pct) ?? "mid"]}
                        radius="full"
                      >
                        历史分位 {drill.pct != null ? `${drill.pct}%` : "—"}
                      </Badge>
                      <span className="text-muted-foreground text-xs">
                        近 5 年采购价水位
                      </span>
                    </div>
                    </div>

                    <Frame dense spacing="sm" className="min-w-0">
                      <FrameHeader>
                        <div className="flex min-w-0 items-center gap-2.5">
                          <IconTile size="sm" aria-hidden="true">
                            <ChartLine />
                          </IconTile>
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <FrameTitle>近 12 月走势</FrameTitle>
                            <FrameDescription className="text-xs">
                              采购均价与采购量 · 缺月断点
                            </FrameDescription>
                          </div>
                        </div>
                      </FrameHeader>
                      <FramePanel>
                        <ChartContainer
                          config={drillConfig}
                          className="h-[200px] w-full"
                        >
                      <ComposedChart
                        data={drill.points}
                        margin={{ top: 10, right: 8, bottom: 0, left: 0 }}
                      >
                        <CartesianGrid vertical={false} strokeDasharray="3 3" />
                        <XAxis
                          dataKey="label"
                          tickLine={false}
                          axisLine={false}
                          tickMargin={8}
                          minTickGap={4}
                        />
                        <YAxis
                          yAxisId="price"
                          width={priceAxisWidth}
                          domain={priceScale.domain}
                          ticks={priceScale.ticks}
                          tickLine={false}
                          axisLine={false}
                          tickMargin={4}
                        />
                        <YAxis
                          yAxisId="qty"
                          orientation="right"
                          width={36}
                          tickLine={false}
                          axisLine={false}
                          tickMargin={4}
                        />
                        <ChartTooltip
                          cursor={{ strokeDasharray: "3 3" }}
                          content={<ChartTooltipContent indicator="line" />}
                        />
                        <Bar
                          yAxisId="qty"
                          dataKey="qty"
                          fill="var(--color-qty)"
                          fillOpacity={0.45}
                          radius={[3, 3, 0, 0]}
                          barSize={16}
                        />
                        <Area
                          yAxisId="price"
                          type="monotone"
                          dataKey="price"
                          stroke="var(--color-price)"
                          fill="var(--color-price)"
                          fillOpacity={0.08}
                          strokeWidth={2}
                          dot={(props: {
                            cx?: number | string | null
                            cy?: number | string | null
                            index?: number
                          }) => {
                            if (
                              props.index == null ||
                              !dotIdx.has(props.index) ||
                              props.cx == null ||
                              props.cy == null
                            ) {
                              return <g key={`dot-${props.index ?? "x"}`} />
                            }
                            return (
                              <circle
                                key={`dot-${props.index}`}
                                cx={Number(props.cx)}
                                cy={Number(props.cy)}
                                r={3}
                                fill="var(--color-price)"
                                stroke="var(--color-card)"
                                strokeWidth={1.5}
                              />
                            )
                          }}
                        />
                      </ComposedChart>
                    </ChartContainer>
                    <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      <span className="flex items-center gap-1.5">
                        <span
                          className={`h-0.5 w-4 rounded-full ${SWATCHES.primary}`}
                        />
                        采购均价（元/吨）
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span
                          className={`size-2 rounded-sm ${SWATCHES.baseline}`}
                        />
                        采购量（吨）
                      </span>
                      {hasGap ? (
                        <span className="ml-auto">断点 = 当月无成交</span>
                      ) : null}
                        </div>
                      </FramePanel>
                    </Frame>

                    <Frame dense spacing="sm" className="min-w-0">
                      <FrameHeader>
                        <div className="flex min-w-0 items-center gap-2.5">
                          <IconTile size="sm" aria-hidden="true">
                            <CircleDollarSign />
                          </IconTile>
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <FrameTitle>采购成本</FrameTitle>
                            <FrameDescription className="text-xs">
                              近 12 月采购量、采购额与月均价区间
                            </FrameDescription>
                          </div>
                        </div>
                      </FrameHeader>
                      <FramePanel>
                        <dl className="grid grid-cols-[7.5rem_1fr] items-center gap-x-4 gap-y-2.5 text-sm">
                      <dt className="text-muted-foreground">近 12 月采购量</dt>
                      <dd className="flex items-center gap-2 font-medium tabular-nums">
                        {drill.qty12.toLocaleString("zh-CN")} 吨
                        <Badge
                          variant={polarityVariant(drill.qtyYoy, "flow")}
                          radius="full"
                          className="text-xs tabular-nums"
                        >
                          {fmtSignedPct(drill.qtyYoy)}
                        </Badge>
                      </dd>
                      <dt className="text-muted-foreground">近 12 月采购额</dt>
                      <dd className="flex items-center gap-2 font-medium tabular-nums">
                        {drill.amount12Wan.toLocaleString("zh-CN")} 万元
                        <Badge
                          variant={polarityVariant(drill.amountYoy, "flow")}
                          radius="full"
                          className="text-xs tabular-nums"
                        >
                          {fmtSignedPct(drill.amountYoy)}
                        </Badge>
                      </dd>
                      <dt className="text-muted-foreground">月均价区间</dt>
                      <dd className="font-medium tabular-nums">
                        {drill.range
                          ? `${fmtPrice(drill.range[0])}–${fmtPrice(drill.range[1])} 元/吨`
                          : "—"}
                      </dd>
                        </dl>
                      </FramePanel>
                    </Frame>

                    <Frame dense spacing="sm" className="min-w-0">
                      <FrameHeader>
                        <div className="flex min-w-0 items-center gap-2.5">
                          <IconTile size="sm" aria-hidden="true">
                            <BarChart3 />
                          </IconTile>
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <FrameTitle>近 5 年价格水位</FrameTitle>
                            <FrameDescription className="text-xs">
                              最新均价在近 5 年采购价中的位置
                            </FrameDescription>
                          </div>
                        </div>
                      </FrameHeader>
                      <FramePanel>
                        {drill.pct == null ? (
                          <span className="text-muted-foreground text-xs">
                            历史样本不足，暂不计算分位
                          </span>
                        ) : (
                          <div className="flex flex-col gap-2">
                            <div className="bg-muted relative h-2 rounded-full">
                              <span className="bg-success/25 absolute inset-y-0 start-0 w-[20%] rounded-s-full" />
                              <span className="bg-warning/25 absolute inset-y-0 end-0 w-[20%] rounded-e-full" />
                              <span
                                aria-hidden="true"
                                className={`border-card absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-sm ${
                                  PCT_DOT[pctBand(drill.pct) ?? "mid"]
                                }`}
                                style={{
                                  left: `${Math.min(98, Math.max(2, drill.pct))}%`,
                                }}
                              />
                            </div>
                            <div className="text-muted-foreground flex items-center justify-between text-[11px]">
                              <span>≤20% 低位</span>
                              <span>中位</span>
                              <span>≥80% 高位</span>
                            </div>
                          </div>
                        )}
                      </FramePanel>
                    </Frame>
                  </div>
                </div>

                <div className={SHEET_FOOTER}>
                  {watched && idx >= 0 ? (
                    <>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label="上一种材料"
                          disabled={!hasPrev}
                          onClick={() => {
                            if (hasPrev) onActiveChange(drills[idx - 1].name)
                          }}
                        >
                          <ChevronLeftIcon />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label="下一种材料"
                          disabled={!hasNext}
                          onClick={() => {
                            if (hasNext) onActiveChange(drills[idx + 1].name)
                          }}
                        >
                          <ChevronRightIcon />
                        </Button>
                        <span className="text-muted-foreground ml-1 text-xs tabular-nums">
                          {idx + 1} / {drills.length}
                        </span>
                      </div>
                      {isAdmin ? (
                        <Button
                          variant="outline"
                          size="default"
                          className="text-destructive hover:text-destructive ml-auto"
                          disabled={busy === drill.name}
                          onClick={() => onRemove(drill.name)}
                        >
                          <XIcon />
                          移出盯盘
                        </Button>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <span className="text-muted-foreground text-xs">
                        未加入盯盘清单 · 仅查询查看
                      </span>
                      {isAdmin ? (
                        <Button
                          variant="outline"
                          size="default"
                          className="ml-auto"
                          disabled={busy === activeName}
                          onClick={() => onAdd(activeName)}
                        >
                          <PlusIcon />
                          加入盯盘
                        </Button>
                      ) : null}
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className={SHEET_BODY}>
                {loading ? (
                  <div className="flex flex-col items-center justify-center gap-2 px-5 py-16 text-center">
                    <Spinner className="text-muted-foreground size-5" />
                    <span className="text-muted-foreground text-xs">
                      正在加载材料数据…
                    </span>
                  </div>
                ) : error ? (
                  <div className="flex flex-col items-center justify-center gap-3 px-5 py-16 text-center">
                    <span className="text-muted-foreground text-xs">
                      材料数据加载失败
                    </span>
                    <Button variant="outline" size="sm" onClick={onRetry}>
                      重试
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

export function PriceTrendView({ data }: { data: PriceTrendData }) {
  const isMobile = useIsMobile(640)
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [isAdmin, setIsAdmin] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [activeMat, setActiveMat] = useState<string | null>(null)
  // 按需查询到的非盯盘材料下钻数据，key = `${basis}|${材料名}`（切口径后自然失效）
  const [extraDrills, setExtraDrills] = useState<Record<string, PriceDrill>>(
    {}
  )
  const [loadingKey, setLoadingKey] = useState<string | null>(null)
  const [errorKey, setErrorKey] = useState<string | null>(null)

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { ok?: boolean; role?: string }) =>
        setIsAdmin(Boolean(j.ok) && j.role === "admin")
      )
      .catch(() => setIsAdmin(false))
  }, [])

  const watchEmptyText = data.cat
    ? `当前品类（${data.cat}）下暂无盯盘材料${
        isAdmin ? "，可搜索本品类材料加入盯盘或切换品类" : "，切换品类查看"
      }`
    : isAdmin
      ? "盯盘清单为空，在右上角搜索材料后加入盯盘"
      : "盯盘清单为空"

  const granLabel = data.gran === "month" ? "月度" : "季度"
  const watchedNames = useMemo(
    () => new Set(data.watch.rows.map((r) => r.name)),
    [data.watch.rows]
  )
  const drillKey = (name: string) => `${data.basis}|${name}`
  const activeDrill = activeMat
    ? (data.drills.find((d) => d.name === activeMat) ??
      extraDrills[drillKey(activeMat)] ??
      null)
    : null
  const activeCategory = activeMat
    ? (activeDrill?.category ??
      data.watch.candidates.find((c) => c.name === activeMat)?.category ??
      "")
    : ""
  const activeWatched = activeMat != null && watchedNames.has(activeMat)
  const activeKey = activeMat ? drillKey(activeMat) : null
  const activeLoading =
    activeMat != null && activeDrill == null && loadingKey === activeKey
  const activeError =
    activeMat != null && activeDrill == null && errorKey === activeKey

  const go = (patch: Partial<PriceQuery>) => {
    setActiveMat(null)
    const next: PriceQuery = {
      gran: data.gran,
      basis: data.basis,
      cat: data.cat,
      ...patch,
    }
    startTransition(() => router.push(priceTrendHref(next)))
  }

  /** 按需取任意样本材料的下钻数据（不写盯盘清单）；已取过的同口径材料直接复用 */
  const fetchDrill = async (name: string) => {
    const key = drillKey(name)
    setLoadingKey(key)
    setErrorKey(null)
    try {
      const res = await fetch(
        `/api/price-trend/material?name=${encodeURIComponent(name)}&basis=${data.basis}`,
        { cache: "no-store" }
      )
      const body: unknown = await res.json().catch(() => null)
      const drill =
        body &&
        typeof body === "object" &&
        (body as { name?: unknown }).name === name
          ? (body as PriceDrill)
          : null
      if (!res.ok || !drill) {
        const msg =
          body &&
          typeof body === "object" &&
          typeof (body as { error?: unknown }).error === "string"
            ? (body as { error: string }).error
            : "查询失败，请稍后重试"
        throw new Error(msg)
      }
      setExtraDrills((cur) => ({ ...cur, [key]: drill }))
    } catch (e) {
      setErrorKey(key)
      toast.error(e instanceof Error ? e.message : "查询失败，请稍后重试")
    } finally {
      setLoadingKey((cur) => (cur === key ? null : cur))
    }
  }

  const openMaterial = (name: string) => {
    setActiveMat(name)
    setErrorKey(null)
    if (
      data.drills.some((d) => d.name === name) ||
      extraDrills[drillKey(name)]
    ) {
      return
    }
    void fetchDrill(name)
  }

  const mutateWatch = async (
    name: string,
    method: "POST" | "DELETE"
  ): Promise<void> => {
    const res = await fetch("/api/price-trend/watchlist", {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    })
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean
      error?: string
    }
    if (!res.ok || !json.ok) {
      throw new Error(
        json.error || (method === "POST" ? "添加失败" : "移除失败")
      )
    }
  }

  const addMaterial = async (name: string) => {
    setBusy(name)
    try {
      await mutateWatch(name, "POST")
      toast.success(`已添加「${name}」到盯盘`)
      router.refresh()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "添加失败")
    } finally {
      setBusy(null)
    }
  }

  const removeMaterial = async (name: string) => {
    setBusy(name)
    try {
      await mutateWatch(name, "DELETE")
      toast.success(`已移除「${name}」`, {
        action: {
          label: "撤销",
          onClick: () => {
            void addMaterial(name)
          },
        },
      })
      setActiveMat((cur) => (cur === name ? null : cur))
      router.refresh()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "移除失败")
    } finally {
      setBusy(null)
    }
  }

  /** 清除自选清单，恢复默认「近期采购额 Top 8」 */
  const resetWatch = async () => {
    setBusy("__reset__")
    try {
      const res = await fetch("/api/price-trend/watchlist/reset", {
        method: "POST",
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
      }
      if (!res.ok || !json.ok) throw new Error(json.error || "恢复失败")
      toast.success("已恢复默认 Top 8 盯盘清单")
      router.refresh()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "恢复失败")
    } finally {
      setBusy(null)
    }
  }

  /* ---------- 综合指数图 ---------- */
  const indexConfig = {
    cur: { label: `${data.year} 年`, theme: SERIES_THEME.primary },
    prev: { label: `${data.prevYear} 年同期`, theme: SERIES_THEME.baseline },
  } satisfies ChartConfig
  const indexScale = useMemo(
    () =>
      niceScale([
        ...data.indexSeries.map((d) => d.cur),
        ...data.indexSeries.map((d) => d.prev),
      ]),
    [data.indexSeries]
  )
  const c = data.composite
  // 本年曲线最后一个有效点（锚定月）：用于画末点 + 「截至 X 月」标记
  const curLast = (() => {
    for (let i = data.indexSeries.length - 1; i >= 0; i--) {
      const p = data.indexSeries[i]
      if (p.cur != null) return p
    }
    return null
  })()

  return (
    <div className="@container flex w-full flex-1 flex-col gap-4">
      {/* 筛选条：页签已在顶栏，这里只放 月度/季度、含税/不含税、品类范围。
          手机（<sm）把 5 个控件收进一个「筛选」按钮 + 弹层，三个维度与桌面完全同源，不删功能。 */}
      <div className="hidden flex-wrap items-center gap-2 sm:flex">
        <ToggleGroup
          multiple={false}
          value={[data.gran]}
          onValueChange={(value: string[]) => {
            const next = value[0]
            if ((next === "month" || next === "quarter") && next !== data.gran) {
              go({ gran: next })
            }
          }}
          variant="outline"
          size="sm"
          disabled={pending}
          aria-label="统计粒度"
        >
          <ToggleGroupItem value="month">月度</ToggleGroupItem>
          <ToggleGroupItem value="quarter">季度</ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup
          multiple={false}
          value={[data.basis]}
          onValueChange={(value: string[]) => {
            const next = value[0]
            if ((next === "tax" || next === "net") && next !== data.basis) {
              go({ basis: next })
            }
          }}
          variant="outline"
          size="sm"
          disabled={pending}
          aria-label="价格口径"
        >
          <ToggleGroupItem value="tax">含税价</ToggleGroupItem>
          <ToggleGroupItem value="net">不含税</ToggleGroupItem>
        </ToggleGroup>
        <Select
          value={data.cat || "all"}
          onValueChange={(value: string | null) => {
            if (!value) return
            go({ cat: value === "all" ? "" : value })
          }}
        >
          <SelectTrigger
            aria-label="品类范围"
            className="h-7 min-w-24 text-xs"
            disabled={pending}
          >
            <span>{data.cat || "全部品类"}</span>
          </SelectTrigger>
          <SelectContent align="start" alignItemWithTrigger={false}>
            <SelectItem value="all">全部品类</SelectItem>
            {data.categoriesAll.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="sm:hidden">
        <Popover>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pending}
                className="h-7 gap-1.5 text-xs"
                aria-label="筛选价格趋势"
              >
                <SlidersHorizontalIcon className="size-3.5" aria-hidden="true" />
              </Button>
            }
          />
          <PopoverContent align="start" className="w-64 p-3">
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs text-muted-foreground">统计粒度</span>
                <ToggleGroup
                  multiple={false}
                  value={[data.gran]}
                  onValueChange={(value: string[]) => {
                    const next = value[0]
                    if ((next === "month" || next === "quarter") && next !== data.gran) {
                      go({ gran: next })
                    }
                  }}
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  aria-label="统计粒度"
                >
                  <ToggleGroupItem value="month">月度</ToggleGroupItem>
                  <ToggleGroupItem value="quarter">季度</ToggleGroupItem>
                </ToggleGroup>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-xs text-muted-foreground">价格口径</span>
                <ToggleGroup
                  multiple={false}
                  value={[data.basis]}
                  onValueChange={(value: string[]) => {
                    const next = value[0]
                    if ((next === "tax" || next === "net") && next !== data.basis) {
                      go({ basis: next })
                    }
                  }}
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  aria-label="价格口径"
                >
                  <ToggleGroupItem value="tax">含税价</ToggleGroupItem>
                  <ToggleGroupItem value="net">不含税</ToggleGroupItem>
                </ToggleGroup>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-xs text-muted-foreground">品类范围</span>
                <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                  <Button
                    type="button"
                    variant={!data.cat ? "secondary" : "outline"}
                    size="sm"
                    disabled={pending}
                    className="h-7 text-xs"
                    onClick={() => go({ cat: "" })}
                  >
                    全部品类
                  </Button>
                  {data.categoriesAll.map((name) => (
                    <Button
                      key={name}
                      type="button"
                      variant={data.cat === name ? "secondary" : "outline"}
                      size="sm"
                      disabled={pending}
                      className="h-7 text-xs"
                      onClick={() => go({ cat: name })}
                    >
                      {name}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <KpiRow data={data} granLabel={granLabel} />

      <div className="grid w-full grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-8">
          <Frame>
            <FrameHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <IconTile size="sm" aria-hidden="true">
                    <Gauge />
                  </IconTile>
                  <div className="flex min-w-0 flex-col gap-1">
                    <FrameTitle>综合价格指数</FrameTitle>
                    <FrameDescription>
                      采购价格加权指数 · 基期 100（{data.prevYear} 年均价）
                    </FrameDescription>
                  </div>
                </div>
                <div className="flex items-end gap-2">
                  <span className="text-3xl leading-none font-semibold tracking-tight tabular-nums">
                    {c.last != null ? c.last.toFixed(1) : "—"}
                  </span>
                  <Badge variant={polarityVariant(c.mom, "price")} radius="full">
                    环比 {fmtSignedPct(c.mom)}
                  </Badge>
                  <Badge variant={polarityVariant(c.yoy, "price")} radius="full">
                    同比 {fmtSignedPct(c.yoy)}
                  </Badge>
                </div>
              </div>
            </FrameHeader>
            <FramePanel>
              <ChartContainer
                config={indexConfig}
                className="h-[248px] w-full md:h-[264px]"
              >
                <ComposedChart
                  data={data.indexSeries}
                  margin={{ top: 12, right: 8, bottom: 0, left: 0 }}
                >
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    minTickGap={4}
                  />
                  <YAxis
                    width={40}
                    domain={indexScale.domain}
                    ticks={indexScale.ticks}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={4}
                  />
                  <ChartTooltip
                    cursor={{ strokeDasharray: "3 3" }}
                    content={<ChartTooltipContent indicator="line" />}
                  />
                  <Area
                    type="monotone"
                    dataKey="cur"
                    stroke="var(--color-cur)"
                    fill="var(--color-cur)"
                    fillOpacity={0.1}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="prev"
                    stroke="var(--color-prev)"
                    strokeWidth={1.75}
                    strokeDasharray="4 4"
                    dot={false}
                  />
                  {curLast ? (
                    <ReferenceDot
                      x={curLast.label}
                      y={curLast.cur ?? 0}
                      r={3.5}
                      fill="var(--color-cur)"
                      stroke="var(--color-card)"
                      strokeWidth={2}
                      label={{
                        value: cutoffLabelOf(data.anchorYm),
                        position: "top",
                        offset: 8,
                        fontSize: 11,
                        fill: "var(--muted-foreground)",
                      }}
                    />
                  ) : null}
                </ComposedChart>
              </ChartContainer>
            </FramePanel>
            <FrameFooter>
              <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span className="flex items-center gap-1.5">
                  <span className={`size-2 rounded-full ${SWATCHES.primary}`} />
                  {data.year} 年
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className={`h-0.5 w-4 rounded-full ${SWATCHES.baseline}`}
                  />
                  {data.prevYear} 年同期
                </span>
              </div>
            </FrameFooter>
          </Frame>
        </div>

        <div className="min-w-0 xl:col-span-4">
          <Frame className="h-full">
            <FrameHeader>
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <IconTile size="sm" aria-hidden="true">
                    <BarChart3 />
                  </IconTile>
                  <div className="flex flex-col gap-1">
                    <FrameTitle>品类价格指数</FrameTitle>
                    <FrameDescription>
                      基期 100 · 按本期指数排序
                    </FrameDescription>
                  </div>
                </div>
                <Badge variant="secondary" radius="full">
                  {data.categoryCount} 类
                </Badge>
              </div>
            </FrameHeader>
            <FramePanel className="flex flex-1 flex-col justify-between gap-4">
              {data.categoryRows.length === 0 ? (
                <div className="text-muted-foreground py-8 text-center text-xs">
                  暂无品类指数
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-3.5">
                    {data.categoryRows.map((row) => (
                      <div
                        key={row.name}
                        className="flex items-center gap-2.5"
                      >
                        <span className="w-16 shrink-0 truncate text-xs font-medium">
                          {row.name}
                        </span>
                        <div className="relative flex min-w-0 flex-1 items-center">
                          <Progress
                            value={row.bar}
                            aria-label={`${row.name} 价格指数`}
                            className={`min-w-0 flex-1 ${BAR_TONE.primary} [&_[data-slot=progress-indicator]]:transition-none`}
                          />
                          <span
                            aria-hidden="true"
                            data-slot="category-base-tick"
                            className="bg-muted-foreground/50 absolute top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
                            style={{ left: `${row.base}%` }}
                          />
                        </div>
                        <span className="w-12 shrink-0 text-right text-sm font-semibold tabular-nums">
                          {row.value.toFixed(1)}
                        </span>
                        <PriceDelta
                          value={row.delta}
                          className="w-16 justify-center"
                        />
                      </div>
                    ))}
                  </div>
                </>
              )}
            </FramePanel>
            <FrameFooter>
              <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  最强{" "}
                  {data.strongest
                    ? `${data.strongest.name} ${fmtSignedPct(data.strongest.delta)}`
                    : "—"}
                </span>
                <span>
                  最弱{" "}
                  {data.weakest
                    ? `${data.weakest.name} ${fmtSignedPct(data.weakest.delta)}`
                    : "—"}
                </span>
              </div>
            </FrameFooter>
          </Frame>
        </div>
      </div>

      {/* 重点材料盯盘 */}
      <Frame>
        <FrameHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <IconTile size="sm" aria-hidden="true">
                <Eye />
              </IconTile>
              <div className="flex min-w-0 flex-col gap-1">
                <FrameTitle>重点材料盯盘</FrameTitle>
                <FrameDescription>
                  {data.watch.custom
                    ? `自选盯盘材料 ${data.watch.rows.length} 种 · 点行查看价格走势与成本分析`
                    : `近期采购额 Top 8 主材 · 点行查看价格走势与成本分析`}
                </FrameDescription>
              </div>
            </div>
            <WatchSearch
              candidates={data.watch.candidates}
              watchedNames={watchedNames}
              cat={data.cat}
              isAdmin={isAdmin}
              busy={busy}
              onPick={openMaterial}
              onAdd={addMaterial}
            />
          </div>
        </FrameHeader>
        <FramePanel className="p-0">
          {isMobile ? (
            <MobileWatchCards
              rows={data.watch.rows}
              onOpen={openMaterial}
              emptyMessage={watchEmptyText}
            />
          ) : (
            <>
          {/* Table 行最小宽度由内容撑开（7 列约 657px），外层 Table 容器才能
              真正横向滚动；只写 w-full 会把 thead 裁在 panel 里且 scrollLeft 无效。 */}
          <Table className="min-w-[640px]">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">材料</TableHead>
                <TableHead>品类</TableHead>
                <TableHead className="text-right">最新价 元/吨</TableHead>
                <TableHead className="text-right">环比</TableHead>
                <TableHead className="text-right">同比</TableHead>
                <TableHead className="w-40">历史分位</TableHead>
                <TableHead className="w-10 pr-4" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.watch.rows.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={7}
                    className="text-muted-foreground py-8 text-center text-xs"
                  >
                    {watchEmptyText}
                  </TableCell>
                </TableRow>
              ) : (
                data.watch.rows.map((row: PriceWatchRow) => (
                  <TableRow
                    key={row.name}
                    onClick={() => openMaterial(row.name)}
                    className="cursor-pointer"
                  >
                    <TableCell className="pl-4 font-medium">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          openMaterial(row.name)
                        }}
                        aria-label={`查看 ${row.name} 价格走势`}
                        className="rounded-sm text-left font-medium underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {row.name}
                      </button>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {row.category}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {fmtPrice(row.price)}
                    </TableCell>
                    <TableCell className="text-right">
                      <PriceDelta value={row.mom} />
                    </TableCell>
                    <TableCell className="text-right">
                      <PriceDelta value={row.yoy} />
                    </TableCell>
                    <TableCell>
                      {row.pct == null ? (
                        <span className="text-muted-foreground text-xs">
                          —
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Progress
                            value={row.pct}
                            aria-label={`${row.name} 历史分位`}
                            className={`w-20 ${PCT_BAR[pctBand(row.pct) ?? "mid"]} [&_[data-slot=progress-indicator]]:transition-none`}
                          />
                          <span className="w-10 text-right text-xs tabular-nums">
                            {row.pct}%
                          </span>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <ChevronRightIcon
                        className="text-muted-foreground ml-auto size-4"
                        aria-hidden="true"
                      />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
            </>
          )}
        </FramePanel>
        {data.watch.custom && isAdmin ? (
          <FrameFooter>
            <div className="text-muted-foreground flex flex-wrap items-center justify-end gap-2 text-xs">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={busy != null}
                onClick={() => void resetWatch()}
              >
                恢复默认清单
              </Button>
            </div>
          </FrameFooter>
        ) : null}
      </Frame>

      <MaterialDrillSheet
        drills={data.drills}
        activeName={activeMat}
        drill={activeDrill}
        anchorYm={data.anchorYm}
        category={activeCategory}
        watched={activeWatched}
        loading={activeLoading}
        error={activeError}
        onActiveChange={setActiveMat}
        onRetry={() => {
          if (activeMat) void fetchDrill(activeMat)
        }}
        isAdmin={isAdmin}
        busy={busy}
        onRemove={removeMaterial}
        onAdd={addMaterial}
      />
    </div>
  )
}
