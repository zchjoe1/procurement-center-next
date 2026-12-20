"use client"

import { useEffect, useMemo, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from "recharts"
import { ChevronRightIcon, PlusIcon, XIcon } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { InventoryMetricsRow } from "@/components/blocks/solution-inventory-2/inventory-metrics-row"
import type { InventoryMetricCard } from "@/components/blocks/solution-inventory-2/data"
import { Button } from "@/components/ui/button"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import type {
  PriceTrendData,
  PriceTrendGran,
  PriceWatchRow,
} from "@/lib/price-trend"

/**
 * 采购分析 · 价格趋势（设计稿 v3 落地）。
 *
 * 版式照 design-1219/source-v2-native/price-mock.tsx：四卡概览 → 综合指数 + 品类
 * 指数 → 重点材料盯盘 → 下钻。页签已挪到顶栏 ProcurementTabs，这里不再画页签。
 *
 * ⛔ 配色只用 ReUI 模板原值：chart-36 的 indigo-500/400 主色 + slate-300/600 基线
 *    （SERIES_THEME / SWATCHES，明暗双值写进 ChartConfig.theme）；Progress 指示条
 *    按 chart-27 用法着色（BAR_TONE）。不写 hex。
 * ⛔ 盯盘默认 = 近期采购额 Top 8（服务端算好）；管理员可添加/移出，清单存
 *    app_setting（price_trend_watchlist）。非管理员不渲染写操作按钮。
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
} as const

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
  mat: string
}

export function priceTrendHref(q: PriceQuery): string {
  const sp = new URLSearchParams()
  sp.set("view", "price")
  sp.set("gran", q.gran)
  sp.set("basis", q.basis)
  if (q.cat) sp.set("cat", q.cat)
  if (q.mat) sp.set("mat", q.mat)
  return `/analysis/procurement?${sp.toString()}`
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
  const cards: InventoryMetricCard[] = [
    {
      id: "index",
      title: "综合价格指数",
      label: `基期 100（${data.prevYear} 年均价）`,
      value: c.last != null ? c.last.toFixed(1) : "—",
      delta: fmtSignedPct(c.mom),
      deltaVariant: polarityVariant(c.mom, "price"),
      detail: `较上${granLabel === "月度" ? "月" : "季"}`,
      tone: "info",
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
      sparkline: sparkOf(data.spend.spark),
      sparkLabel: "近 12 个月采购额走势",
    },
  ]
  return (
    <div className="@container w-full">
      <InventoryMetricsRow metrics={cards} ariaLabel="价格趋势概览" />
    </div>
  )
}

function AddMaterialDialog({
  data,
  open,
  onOpenChange,
  busy,
  onAdd,
}: {
  data: PriceTrendData
  open: boolean
  onOpenChange: (open: boolean) => void
  busy: string | null
  onAdd: (name: string) => void
}) {
  const [q, setQ] = useState("")
  const watched = useMemo(
    () => new Set(data.watch.rows.map((r) => r.name)),
    [data.watch.rows]
  )
  const list = useMemo(() => {
    const kw = q.trim().toLowerCase()
    return data.watch.candidates
      .filter((c) => !watched.has(c.name))
      .filter(
        (c) =>
          !kw ||
          c.name.toLowerCase().includes(kw) ||
          c.category.toLowerCase().includes(kw)
      )
      .slice(0, 80)
  }, [data.watch.candidates, watched, q])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>添加盯盘材料</DialogTitle>
          <DialogDescription>
            从指数样本（吨计价材料）里选，按近期采购额排序。
          </DialogDescription>
        </DialogHeader>
        <Input
          aria-label="搜索盯盘材料"
          placeholder="搜索材料名或品类"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="h-8"
        />
        <div className="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
          {list.length === 0 ? (
            <div className="text-muted-foreground py-6 text-center text-xs">
              没有匹配的候选材料
            </div>
          ) : (
            list.map((c) => (
              <button
                key={c.name}
                type="button"
                disabled={busy != null}
                onClick={() => onAdd(c.name)}
                className="hover:bg-muted flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs disabled:opacity-50"
              >
                <span className="truncate font-medium">{c.name}</span>
                <span className="text-muted-foreground shrink-0 tabular-nums">
                  {c.category} · {c.amount12Wan.toLocaleString("zh-CN")} 万
                </span>
              </button>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function PriceTrendView({ data }: { data: PriceTrendData }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [isAdmin, setIsAdmin] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const currentMat = data.drill?.name ?? ""
  const drilledRef = useRef<HTMLDivElement | null>(null)
  const prevMatRef = useRef(currentMat)

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { ok?: boolean; role?: string }) =>
        setIsAdmin(Boolean(j.ok) && j.role === "admin")
      )
      .catch(() => setIsAdmin(false))
  }, [])

  const granLabel = data.gran === "month" ? "月度" : "季度"

  const go = (patch: Partial<PriceQuery>) => {
    const next: PriceQuery = {
      gran: data.gran,
      basis: data.basis,
      cat: data.cat,
      mat: currentMat,
      ...patch,
    }
    startTransition(() => router.push(priceTrendHref(next)))
  }

  const selectMaterial = (name: string) => {
    if (name === currentMat) return
    go({ mat: name })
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
      setAddOpen(false)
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
      toast.success(`已移除「${name}」`)
      router.refresh()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "移除失败")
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

  /* ---------- 下钻图 ---------- */
  const drill = data.drill
  const drillConfig = {
    price: { label: "采购均价（元/吨）", theme: SERIES_THEME.primary },
    qty: { label: "采购量（吨）", theme: SERIES_THEME.baseline },
  } satisfies ChartConfig
  const drillPriceScale = useMemo(
    () => niceScale(drill ? drill.points.map((p) => p.price) : []),
    [drill]
  )

  /* 只在用户切换材料后把下钻区滚回视口；首次挂载不滚动（否则开页就跳到底部） */
  useEffect(() => {
    if (prevMatRef.current === currentMat) return
    prevMatRef.current = currentMat
    drilledRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" })
  }, [currentMat])

  return (
    <div className="@container flex w-full flex-1 flex-col gap-4">
      {/* 筛选条：页签已在顶栏，这里只放 月度/季度、含税/不含税、品类范围 */}
      <div className="flex flex-wrap items-center gap-2">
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

      <KpiRow data={data} granLabel={granLabel} />

      <div className="grid w-full grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-8">
          <Frame>
            <FrameHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <FrameTitle>综合价格指数</FrameTitle>
                  <FrameDescription>
                    采购价格加权指数 · 基期 100（{data.prevYear} 年均价）
                  </FrameDescription>
                </div>
                <div className="flex items-end gap-2">
                  <span className="text-3xl leading-none font-semibold tracking-tight tabular-nums">
                    {c.last != null ? c.last.toFixed(1) : "—"}
                  </span>
                  <Badge variant={polarityVariant(c.mom, "price")} radius="full">
                    环比 {fmtSignedPct(c.mom)}
                  </Badge>
                  <Badge variant="outline" radius="full">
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
                <span className="ml-auto">
                  按{granLabel}采购额加权 · 样本 {data.sampleCount} 种材料
                </span>
              </div>
            </FrameFooter>
          </Frame>
        </div>

        <div className="min-w-0 xl:col-span-4">
          <Frame className="h-full">
            <FrameHeader>
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <FrameTitle>品类价格指数</FrameTitle>
                  <FrameDescription>
                    基期 100 · 按本期指数排序
                  </FrameDescription>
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
                <div className="flex flex-col gap-3.5">
                  {data.categoryRows.map((row) => (
                    <div key={row.name} className="flex items-center gap-2.5">
                      <span className="w-16 shrink-0 truncate text-xs font-medium">
                        {row.name}
                      </span>
                      <Progress
                        value={row.bar}
                        aria-label={`${row.name} 价格指数`}
                        className={`min-w-0 flex-1 ${BAR_TONE.primary} [&_[data-slot=progress-indicator]]:transition-none`}
                      />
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
            <div className="flex min-w-0 flex-col gap-1">
              <FrameTitle>重点材料盯盘</FrameTitle>
              <FrameDescription>
                {data.watch.custom
                  ? `自选盯盘材料 ${data.watch.rows.length} 种 · 点行查看价格走势与成本分析`
                  : `近期采购额 Top 8 主材 · 点行查看价格走势与成本分析`}
              </FrameDescription>
            </div>
            {isAdmin ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setAddOpen(true)}
                >
                  <PlusIcon />
                  添加盯盘材料
                </Button>
              </div>
            ) : null}
          </div>
        </FrameHeader>
        <FramePanel className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">材料</TableHead>
                <TableHead>品类</TableHead>
                <TableHead className="text-right">当前价 元/吨</TableHead>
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
                    {isAdmin
                      ? "盯盘清单为空，点「添加盯盘材料」加入关注的材料"
                      : "盯盘清单为空"}
                  </TableCell>
                </TableRow>
              ) : (
                data.watch.rows.map((row: PriceWatchRow) => {
                  const on = row.name === currentMat
                  return (
                    <TableRow
                      key={row.name}
                      data-selected={on ? "true" : undefined}
                      tabIndex={0}
                      onClick={() => selectMaterial(row.name)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          selectMaterial(row.name)
                        }
                      }}
                      className={
                        on
                          ? "bg-muted/60 hover:bg-muted/60 cursor-pointer"
                          : "cursor-pointer"
                      }
                    >
                      <TableCell className="pl-4">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{row.name}</span>
                          {on ? (
                            <Badge variant="primary-light" radius="full">
                              下钻中
                            </Badge>
                          ) : null}
                        </div>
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
                              className={`w-20 ${BAR_TONE.primary} [&_[data-slot=progress-indicator]]:transition-none`}
                            />
                            <span className="w-10 text-right text-xs tabular-nums">
                              {row.pct}%
                            </span>
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`下钻 ${row.name}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            selectMaterial(row.name)
                          }}
                        >
                          <ChevronRightIcon />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </FramePanel>
        <FrameFooter>
          <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>
              历史分位 = 当前价在近 5 年采购价中的位置 · ≥80% 视为高位
            </span>
            <span>共 {data.watch.rows.length} 种盯盘材料</span>
          </div>
        </FrameFooter>
      </Frame>

      {/* 下钻：选中材料 */}
      {drill ? (
        <div ref={drilledRef}>
          <Frame>
            <FrameHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <FrameTitle>{drill.name} · 价格走势与采购成本</FrameTitle>
                  <FrameDescription>
                    下钻视图 · 近 12 个月采购均价、采购量与成本变化
                  </FrameDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" radius="full">
                    {drill.category}
                  </Badge>
                  <Badge variant="warning-light" radius="full">
                    历史分位 {drill.pct != null ? `${drill.pct}%` : "—"}
                  </Badge>
                  {isAdmin ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy === drill.name}
                      onClick={() => removeMaterial(drill.name)}
                    >
                      <XIcon />
                      移出盯盘
                    </Button>
                  ) : null}
                </div>
              </div>
            </FrameHeader>
            <FramePanel>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_264px]">
                <div className="min-w-0">
                  <ChartContainer
                    config={drillConfig}
                    className="h-[220px] w-full"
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
                        width={44}
                        domain={drillPriceScale.domain}
                        ticks={drillPriceScale.ticks}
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
                        dot={false}
                      />
                    </ComposedChart>
                  </ChartContainer>
                </div>
                <div className="grid grid-cols-2 gap-3 self-stretch">
                  <div className="bg-muted/40 border-border/60 flex flex-col justify-between gap-2 rounded-lg border px-3 py-2.5">
                    <span className="text-muted-foreground text-xs">
                      当前均价
                    </span>
                    <div className="flex flex-wrap items-baseline gap-1">
                      <span className="text-base leading-none font-semibold whitespace-nowrap tabular-nums">
                        {fmtPrice(drill.currentPrice)}
                      </span>
                      <span className="text-muted-foreground text-[11px] whitespace-nowrap">
                        元/吨
                      </span>
                    </div>
                    <PriceDelta value={drill.mom} className="w-fit text-xs" />
                  </div>
                  <div className="bg-muted/40 border-border/60 flex flex-col justify-between gap-2 rounded-lg border px-3 py-2.5">
                    <span className="text-muted-foreground text-xs">
                      近 12 月采购量
                    </span>
                    <div className="flex flex-wrap items-baseline gap-1">
                      <span className="text-base leading-none font-semibold whitespace-nowrap tabular-nums">
                        {drill.qty12.toLocaleString("zh-CN")}
                      </span>
                      <span className="text-muted-foreground text-[11px] whitespace-nowrap">
                        吨
                      </span>
                    </div>
                    <Badge
                      variant={polarityVariant(drill.qtyYoy, "flow")}
                      radius="full"
                      className="w-fit text-xs tabular-nums"
                    >
                      {fmtSignedPct(drill.qtyYoy)}
                    </Badge>
                  </div>
                  <div className="bg-muted/40 border-border/60 flex flex-col justify-between gap-2 rounded-lg border px-3 py-2.5">
                    <span className="text-muted-foreground text-xs">
                      近 12 月采购额
                    </span>
                    <div className="flex flex-wrap items-baseline gap-1">
                      <span className="text-base leading-none font-semibold whitespace-nowrap tabular-nums">
                        {drill.amount12Wan.toLocaleString("zh-CN")}
                      </span>
                      <span className="text-muted-foreground text-[11px] whitespace-nowrap">
                        万元
                      </span>
                    </div>
                    <Badge
                      variant={polarityVariant(drill.amountYoy, "flow")}
                      radius="full"
                      className="w-fit text-xs tabular-nums"
                    >
                      {fmtSignedPct(drill.amountYoy)}
                    </Badge>
                  </div>
                  <div className="bg-muted/40 border-border/60 flex flex-col justify-between gap-2 rounded-lg border px-3 py-2.5">
                    <span className="text-muted-foreground text-xs">
                      价格区间
                    </span>
                    <div className="flex flex-wrap items-baseline gap-1">
                      <span className="text-base leading-none font-semibold whitespace-nowrap tabular-nums">
                        {drill.range
                          ? `${fmtPrice(drill.range[0])}–${fmtPrice(drill.range[1])}`
                          : "—"}
                      </span>
                      <span className="text-muted-foreground text-[11px] whitespace-nowrap">
                        元/吨
                      </span>
                    </div>
                    <span className="text-muted-foreground text-xs">
                      近 12 月低–高
                    </span>
                  </div>
                </div>
              </div>
            </FramePanel>
          </Frame>
        </div>
      ) : null}

      {isAdmin ? (
        <AddMaterialDialog
          data={data}
          open={addOpen}
          onOpenChange={setAddOpen}
          busy={busy}
          onAdd={addMaterial}
        />
      ) : null}
    </div>
  )
}
