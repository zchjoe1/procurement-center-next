/**
 * 本月亮点（质量汇总）：单一面板里一卡一主题讲质量——
 * 合格率 + 较上月差值、一条刻度条、三枚批次徽章、本月品类合格率、
 * 最低品类，以及最新月不合格批次明细（批次 / 材料 / 不合格项）。
 *
 * 2026-12-19 按老板确认的 A4 方案重排：删掉采购额环比（KPI 卡已有）、
 * 去掉重复的「不合格」面板与计数徽章、品类行去占比列并让条与数字同色、
 * 最低品类独立成行、不合格批次改三列表格。组件用 Frame / Badge /
 * Progress(ToneBar) / Separator / Button，均为站点现有 ReUI / UI 原语。
 */
import {
  LayersIcon,
  Sparkles,
  TrendingDownIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import { formatPercent } from "./format"
import { HeaderMenu } from "./header-menu"
import { UI_ICONS } from "./icons"
import { type QualitySummaryPayload } from "./quality-types"
import { PanelEmpty } from "./surface-states"
import { ToneBar, type Tone } from "./value-faces"

type SummaryState = "ready" | "loading" | "failed"

/** 不合格列表最多列出的行数；更多的走「查看全部」。 */
const FAIL_ROWS = 6

function marginTone(margin: number, target: number | null): Tone {
  if (target == null) return "void"
  if (margin >= target) return "good"
  return margin >= target - 0.05 ? "warn" : "risk"
}

/** 条与数字同色：达标绿 / 差 5pp 内琥珀 / 再低红。 */
const TONE_TEXT: Record<Tone, string> = {
  good: "text-success-foreground",
  warn: "text-warning-foreground",
  risk: "text-destructive",
  void: "text-muted-foreground",
}

function RateBadge({ diff }: { diff: number | null }) {
  if (diff == null) return null
  const up = diff >= 0
  return (
    <Badge
      variant={up ? "success-light" : "warning-light"}
      className="gap-1 px-1.5 text-xs tabular-nums"
    >
      {up ? (
        <TrendingUpIcon className="size-3" aria-hidden="true" />
      ) : (
        <TrendingDownIcon className="size-3" aria-hidden="true" />
      )}
      <span>
        较上月 {up ? "+" : ""}
        {diff.toFixed(1)}pp
      </span>
    </Badge>
  )
}

/** 上月合格率作 1px 刻度穿过进度条；value 是 0–100 的百分数。 */
function SummaryBar({
  value,
  tone,
  target,
  label,
  className,
}: {
  value: number
  tone: Tone
  target: number | null
  label: string
  className?: string
}) {
  return (
    <span className={cn("relative flex min-w-0 items-center", className)}>
      <ToneBar value={value} tone={tone} label={label} className="flex-1" />
      {target != null ? (
        <span
          aria-hidden="true"
          className="absolute -inset-y-1 w-px bg-foreground/60"
          style={{ left: `${target}%` }}
        />
      ) : null}
    </span>
  )
}

function SummarySkeleton() {
  return (
    <FramePanel
      role="status"
      aria-busy="true"
      aria-label="Loading summary"
      className="flex flex-col gap-3"
    >
      <Skeleton className="h-5 w-24" />
      <Skeleton className="h-9 w-28" />
      <Skeleton className="h-1.5 w-full" />
      <Skeleton className="h-4 w-32" />
    </FramePanel>
  )
}

export function MarginSummary({
  metrics,
  state,
  onOpenFailures,
  onOpenDetail,
  onExport,
  onCopy,
}: {
  metrics: QualitySummaryPayload
  state: SummaryState
  onOpenFailures: () => void
  onOpenDetail: () => void
  onExport: () => void
  onCopy: (text: string, title: string) => void
}) {
  const target = metrics.prevRate
  const failRows = metrics.failBatches.slice(0, FAIL_ROWS)

  return (
    // 右栏等高布局下撑满所在行，底部与左栏趋势图对齐。
    <Frame dense stacked spacing="default" className="w-full">
      <FrameHeader className="flex-row items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile variant="frame" size="sm" aria-hidden="true">
            <Sparkles />
          </IconTile>
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>本月亮点</FrameTitle>
            <FrameDescription className="truncate">
              {metrics.period.replace("-", "年")}月 · 采购中心
            </FrameDescription>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <div className="flex items-center gap-2">
            <HeaderMenu label="Summary options">
              <DropdownMenuGroup>
                <DropdownMenuLabel>检测数据</DropdownMenuLabel>
                <DropdownMenuItem onClick={onOpenFailures}>
                  {UI_ICONS.chase}
                  查看不合格批次
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>汇总</DropdownMenuLabel>
                <DropdownMenuItem onClick={onExport}>
                  {UI_ICONS.download}
                  导出摘要
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    onCopy(
                      `${metrics.period}: 合格率 ${metrics.rate == null ? "—" : `${metrics.rate}%`}，上月 ${metrics.prevRate == null ? "—" : `${metrics.prevRate}%`}，${metrics.pass}/${metrics.batches} 批合格。`,
                      "摘要已复制"
                    )
                  }
                >
                  {UI_ICONS.copy}
                  复制摘要
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </HeaderMenu>
          </div>
        </div>
      </FrameHeader>
      {state === "loading" ? (
        <SummarySkeleton />
      ) : state === "failed" ? (
        <FramePanel className="flex flex-col justify-center">
          <PanelEmpty
            className="py-8"
            title="质量数据不可用"
            description="检测数据加载后显示在这里。"
          />
        </FramePanel>
      ) : (
        <FramePanel className="flex flex-col gap-0">
          {/* 主指标：合格率 + 较上月差值徽标 + 上月基准 */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs leading-4 text-muted-foreground">
                质量合格率
              </div>
              <div className="mt-1 text-4xl leading-none font-semibold tracking-tight text-foreground tabular-nums">
                {metrics.rate == null ? "—" : formatPercent(metrics.rate / 100)}
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5 pt-0.5">
              <RateBadge diff={metrics.diff} />
              <span className="text-xs leading-4 text-muted-foreground tabular-nums">
                {metrics.prevRate == null ? "上月 —" : `上月 ${metrics.prevRate}%`}
                {metrics.momPartial ? (
                  <span
                    className="ms-1 text-muted-foreground/80"
                    title="本月尚未结束，合格率为截至当前的未完月口径"
                  >
                    · 未完月
                  </span>
                ) : null}
              </span>
            </div>
          </div>
          <SummaryBar
            value={
              metrics.rate == null ? 0 : Math.max(0, Math.min(100, metrics.rate))
            }
            tone={metrics.rate == null ? "void" : "good"}
            target={target}
            label={`合格率 ${metrics.rate == null ? "—" : formatPercent(metrics.rate / 100)}，上月 ${metrics.prevRate == null ? "—" : `${metrics.prevRate}%`}`}
            className="mt-3.5 w-full"
          />
          {/* 批次统计徽章：合格 / 不合格 / 共 */}
          <div className="mt-3.5 flex flex-wrap items-center gap-1.5 tabular-nums">
            <Badge
              variant="success-light"
              className="gap-0.75 px-1.5 text-xs"
            >
              合格 <span className="font-semibold">{metrics.pass}</span> 批
            </Badge>
            <Badge
              variant="destructive-light"
              className="gap-0.75 px-1.5 text-xs"
            >
              不合格 <span className="font-semibold">{metrics.fail}</span> 批
            </Badge>
            <Badge
              variant="outline"
              className="gap-0.75 px-1.5 text-xs text-muted-foreground"
            >
              共 <span className="font-semibold text-foreground">{metrics.batches}</span>{" "}
              批
            </Badge>
          </div>

          <Separator className="mt-3 mb-2.5" />

          {/* 品类：与主指标同月口径，条与数字同色，右侧为上月刻度说明 */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs leading-4 text-muted-foreground">
                <LayersIcon className="size-3" aria-hidden="true" />
                按品类 · 本月合格率
              </span>
              <span className="shrink-0 text-xs leading-4 text-muted-foreground/80 tabular-nums">
                {metrics.prevRate == null
                  ? "无上月基准"
                  : `刻度 = 上月 ${metrics.prevRate}%`}
              </span>
            </div>
            <ul className="flex flex-col">
              {metrics.categories.map((category) => {
                const margin = category.rate / 100
                const tone = marginTone(
                  margin,
                  target == null ? null : target / 100
                )
                return (
                  <li key={category.name}>
                    <Button
                      variant="ghost"
                      type="button"
                      onClick={onOpenDetail}
                      className="group/row flex h-[26px] w-full shrink items-center justify-start gap-2 rounded-none border-0 bg-transparent p-0 text-start font-normal whitespace-normal outline-none hover:bg-transparent focus-visible:ring-2 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-0"
                    >
                      <span className="min-w-0 flex-1 truncate text-xs leading-4 text-foreground underline-offset-4 group-hover/row:underline">
                        {category.name}
                      </span>
                      <span aria-hidden="true" className="flex w-[84px] shrink-0">
                        <SummaryBar
                          value={category.rate}
                          tone={tone}
                          target={target}
                          label={`${category.name} 合格率`}
                          className="w-full"
                        />
                      </span>
                      <span
                        className={cn(
                          "w-[42px] shrink-0 text-end text-xs leading-4 font-medium tabular-nums",
                          TONE_TEXT[tone]
                        )}
                      >
                        {formatPercent(margin)}
                      </span>
                    </Button>
                  </li>
                )
              })}
            </ul>
          </div>

          {metrics.lowest ? (
            <div className="mt-1 flex items-center justify-between gap-2 border-t pt-2 text-xs leading-4">
              <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap">
                <span className="text-muted-foreground">最低</span>
                <span className="font-medium text-foreground">
                  {metrics.lowest.name}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  · {metrics.lowest.batches} 批
                </span>
              </span>
              <span className="shrink-0 font-medium text-destructive tabular-nums">
                {formatPercent(metrics.lowest.rate / 100)}
              </span>
            </div>
          ) : null}

          <Separator className="mt-3 mb-2.5" />

          {/* 不合格批次明细：批次号 / 材料 / 不合格项；出口统一收在 footer「查看明细」与菜单 */}
          <div className="mb-1.5 flex items-center gap-1.5 border-b border-border/70 pb-1.25">
            <TriangleAlertIcon
              className="size-3.5 shrink-0 text-destructive"
              aria-hidden="true"
            />
            <span className="text-xs leading-4 text-muted-foreground">
              不合格批次
            </span>
            {metrics.fail > failRows.length ? (
              <span className="text-xs leading-4 text-muted-foreground/80 tabular-nums">
                共 {metrics.fail} 批，显示前 {failRows.length} 条
              </span>
            ) : null}
          </div>
          {failRows.length === 0 ? (
            <p className="py-1 text-xs leading-4 text-muted-foreground">
              本月无不合格批次
            </p>
          ) : (
            <Table className="table-fixed">
              <TableHeader>
                <TableRow className="border-border/70 hover:bg-transparent">
                  <TableHead className="h-auto w-16 px-0 pb-0.5 align-middle text-xs leading-4 font-normal text-muted-foreground">
                    批次
                  </TableHead>
                  <TableHead className="h-auto px-0 pb-0.5 pl-1.5 align-middle text-xs leading-4 font-normal text-muted-foreground">
                    材料
                  </TableHead>
                  <TableHead className="h-auto w-[144px] px-0 pb-0.5 align-middle text-right text-xs leading-4 font-normal text-muted-foreground">
                    不合格项
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {failRows.map((batch, index) => (
                  <TableRow
                    key={batch.no}
                    className={cn(
                      "hover:bg-transparent",
                      index < failRows.length - 1
                        ? "border-b border-border/70"
                        : "border-0"
                    )}
                  >
                    <TableCell className="px-0 py-1 align-middle text-xs leading-4 whitespace-nowrap text-muted-foreground tabular-nums">
                      {batch.no}
                    </TableCell>
                    <TableCell
                      title={batch.material}
                      className="overflow-hidden px-0 py-1 pl-1.5 align-middle text-xs leading-4 text-ellipsis whitespace-nowrap text-foreground"
                    >
                      {batch.material}
                    </TableCell>
                    <TableCell
                      title={batch.failItems || undefined}
                      className={cn(
                        "overflow-hidden px-0 py-1 text-right align-middle text-xs leading-4 text-ellipsis whitespace-nowrap tabular-nums",
                        batch.failItems
                          ? "text-destructive"
                          : "text-muted-foreground"
                      )}
                    >
                      {batch.failItems || "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </FramePanel>
      )}
      {/* 一卡一主题：footer 只留唯一主操作「查看明细」（采购额环比归 KPI 卡）。 */}
      <FrameFooter className="flex-row items-center justify-end gap-3 py-1">
        <Button type="button" size="sm" onClick={onOpenDetail}>
          {UI_ICONS.publish}
          <span>查看明细</span>
        </Button>
      </FrameFooter>
    </Frame>
  )
}
