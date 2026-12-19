"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { cn } from "cn"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group"

import type { StockoutRunwayPayload } from "@/lib/stockout-runway"

import {
  daysFor,
  driftedRunways,
  formatDays,
  formatTons,
  LIVE_INTERVAL_MS,
  runwaysOf,
  statsOf,
  TIERS,
  TIER_ORDER,
  toCsv,
  type Basis,
  type Runway,
} from "./data"
import { TOAST_ERROR_ICON, TOAST_SUCCESS_ICON, UI_ICONS } from "./icons"
import { SlopeChart } from "./slope-chart"
import { StatStrip } from "./stat-strip"
import { TierBadge, TierFace } from "./value-faces"

const BASES: ReadonlyArray<{ value: Basis; label: string }> = [
  { value: "now", label: "可支撑天数" },
  { value: "baseline", label: "安全线天数" },
]

/** The inspected material: who it is on the left, when it runs out on the right. */
function Inspector({
  runway,
  pinned,
  onClear,
}: {
  runway: Runway
  pinned: boolean
  onClear: () => void
}) {
  return (
    <>
      <div className="flex min-w-0 items-center gap-2">
        <span className="text-foreground truncate font-mono text-xs font-medium">
          {runway.fullName}
        </span>
        <TierBadge tier={runway.tier} />
      </div>
      <div className="text-muted-foreground flex shrink-0 items-center gap-4 text-xs tabular-nums">
        <span className="hidden @2xl:inline">{runway.category}</span>
        <span className="hidden @xl:inline">
          缺口{" "}
          <span className="text-foreground font-medium">
            {formatTons(runway.gapTon)}
          </span>
        </span>
        <span>
          {formatDays(runway.daysNow)} · 真值{" "}
          <span className="text-foreground font-medium">
            {formatDays(runway.realDaysNow)}
          </span>
        </span>
        {pinned ? (
          <Button
            variant="ghost"
            size="xs"
            onClick={onClear}
            className="text-muted-foreground"
          >
            {UI_ICONS.close}
            清除
          </Button>
        ) : null}
      </div>
    </>
  )
}

/**
 * 缺货跑道图：真数据 + 原版 5 秒 live 动效。
 * ⛔ live tick 只驱动模拟出库漂移（视觉重排），真天数留 realDays*，
 *    CSV / 摘要 / inspector 的真值一栏都用真值——动效是演示，不冒充预测。
 */
export function Chart({ payload }: { payload: StockoutRunwayPayload | null }) {
  const [tick, setTick] = useState(0)
  const [basis, setBasis] = useState<Basis>("now")
  /** 口径自动轮播；用户手动点过 toggle 就停自动，尊重用户意图。 */
  const [autoBasis, setAutoBasis] = useState(true)
  const [paused, setPaused] = useState(false)
  const [onscreen, setOnscreen] = useState(true)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [pinnedId, setPinnedId] = useState<string | null>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const live = !paused && onscreen

  // Live ticks stop while the block is scrolled out of view.
  useEffect(() => {
    const frame = frameRef.current
    if (!frame || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(([entry]) =>
      setOnscreen(entry.isIntersecting)
    )
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (document.documentElement.dataset.demo === "frozen") return
    if (!live) return
    const timer = window.setInterval(() => {
      if (!document.hidden) setTick((value) => value + 1)
    }, LIVE_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [live])

  // 每 2 拍（10 秒）自动切换口径；手动点过 toggle 后不再自动切。
  useEffect(() => {
    if (!autoBasis || tick === 0 || tick % 2 !== 0) return
    setBasis((b) => (b === "now" ? "baseline" : "now"))
  }, [tick, autoBasis])

  const baseRunways = useMemo(
    () => (payload ? runwaysOf(payload) : []),
    [payload]
  )
  const runways = useMemo(
    () => driftedRunways(baseRunways, tick),
    [baseRunways, tick]
  )
  const stats = useMemo(
    () =>
      statsOf(
        runways,
        payload ?? {
          items: [],
          total: 0,
          covered: 0,
          outCount: 0,
          gapTotalTon: 0,
          shortest: null,
          fetchedAt: "",
        }
      ),
    [runways, payload]
  )
  const activeId = hoverId ?? pinnedId
  const focus =
    runways.find((item) => item.id === activeId) ?? stats.shortest ?? runways[0]

  const exportCsv = () => {
    // 导真值（runwaysOf 的原版），不导模拟漂移。
    const url = URL.createObjectURL(
      new Blob([toCsv(baseRunways)], { type: "text/csv" })
    )
    const link = document.createElement("a")
    link.href = url
    link.download = "缺货跑道.csv"
    link.click()
    URL.revokeObjectURL(url)
    toast.success("已导出", {
      icon: TOAST_SUCCESS_ICON,
      description: `${baseRunways.length} 个物料的真天数（非动效模拟值）。`,
    })
  }

  const copySummary = () => {
    // 摘要用真值：缺口/覆盖/最短天数都取 payload 原值。
    const summary = `待补 ${stats.count} 项、缺口 ${formatTons(stats.gapTotalTon)}；缺货 ${stats.outCount} 项；天数覆盖 ${stats.covered}/${stats.count}（按上月日均）。`
    if (typeof navigator === "undefined" || !navigator.clipboard) {
      toast.error("剪贴板不可用", { icon: TOAST_ERROR_ICON })
      return
    }
    navigator.clipboard.writeText(summary).then(
      () =>
        toast.success("已复制摘要", {
          icon: TOAST_SUCCESS_ICON,
          description: "可直接粘贴到采购群。",
        }),
      () => toast.error("复制失败", { icon: TOAST_ERROR_ICON })
    )
  }

  if (!payload || runways.length === 0) {
    return (
      <Frame
        ref={frameRef}
        dense
        stacked
        spacing="default"
        data-reui-block="chart-50"
        className="@container w-full"
      >
        <FrameHeader className="min-w-0 flex-row flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>缺货跑道</FrameTitle>
            <FrameDescription>暂无缺货数据</FrameDescription>
          </div>
        </FrameHeader>
      </Frame>
    )
  }

  return (
    <Frame
      ref={frameRef}
      dense
      stacked
      spacing="default"
      data-reui-block="chart-50"
      className="@container w-full"
    >
      <FrameHeader className="min-w-0 flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <FrameTitle className="flex items-center gap-2">
            缺货跑道
            <Badge variant="outline" className="gap-1.5">
              <span className="relative flex size-1.5" aria-hidden="true">
                {live ? (
                  <span className="bg-success absolute inset-0 animate-ping rounded-full opacity-60 motion-reduce:animate-none" />
                ) : null}
                <span
                  className={cn(
                    "relative size-1.5 rounded-full",
                    live ? "bg-success" : "bg-muted-foreground"
                  )}
                />
              </span>
              {live ? "Live · 模拟" : "Paused"}
            </Badge>
          </FrameTitle>
        </div>
        <div className="flex items-center gap-2">
          {/* Re-clicking the pressed item sends an empty array; the guard
              keeps one basis on. */}
          <ToggleGroup
            multiple={false}
            value={[basis]}
            onValueChange={(value: string[]) => {
              const next = BASES.find((item) => item.value === value[0])
              if (next) {
                setBasis(next.value)
                setAutoBasis(false) // 手动接管，停止自动轮播
              }
            }}
            variant="outline"
            size="sm"
            spacing={0}
            aria-label="跑道口径"
          >
            {BASES.map((item) => (
              <ToggleGroupItem
                key={item.value}
                value={item.value}
                className="text-muted-foreground data-pressed:text-foreground"
              >
                {item.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="跑道选项"
                />
              }
            >
              {UI_ICONS.more}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuGroup>
                <DropdownMenuLabel>动态</DropdownMenuLabel>
                <DropdownMenuCheckboxItem
                  checked={!paused}
                  onCheckedChange={(checked) => setPaused(!checked)}
                  closeOnClick
                >
                  模拟波动
                </DropdownMenuCheckboxItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>分享</DropdownMenuLabel>
                <DropdownMenuItem onClick={exportCsv}>
                  {UI_ICONS.download}
                  导出 CSV
                </DropdownMenuItem>
                <DropdownMenuItem onClick={copySummary}>
                  {UI_ICONS.copy}
                  复制摘要
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </FrameHeader>

      <FramePanel>
        <StatStrip
          runways={runways}
          baseRunways={baseRunways}
          payload={payload}
          tick={tick}
        />
      </FramePanel>

      <FramePanel className="min-w-0">
        <div className="overflow-x-auto">
          <div className="min-w-3xl">
            <div className="text-muted-foreground flex items-center justify-between gap-4 text-xs">
              <span className="w-36 text-end">物料，按上月出库</span>
              <span className="flex items-center gap-3">
                {TIER_ORDER.map((tier) => (
                  <TierFace key={tier} tier={tier} />
                ))}
              </span>
              <span className="w-40">
                {basis === "now" ? "可支撑天数" : "安全线天数"}
              </span>
            </div>
            <SlopeChart
              runways={runways}
              basis={basis}
              activeId={activeId}
              onHover={setHoverId}
              onSelect={(id) =>
                setPinnedId((current) => (current === id ? null : id))
              }
            />
          </div>
        </div>
        <ul className="sr-only">
          {runways.map((item) => (
            <li key={item.id}>
              {item.fullName}，{TIERS[item.tier].label}：模拟可支撑{" "}
              {formatDays(item.daysNow)}，真值 {formatDays(item.realDaysNow)}，
              安全线 {formatDays(item.realDaysBaseline)}
            </li>
          ))}
        </ul>
      </FramePanel>

      <FrameFooter className="min-w-0 flex-row items-center justify-between gap-4">
        {focus ? (
          <Inspector
            runway={focus}
            pinned={pinnedId !== null}
            onClear={() => setPinnedId(null)}
          />
        ) : null}
      </FrameFooter>
    </Frame>
  )
}
