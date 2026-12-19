"use client"

import {
  CircleDotIcon,
  FlaskConicalIcon,
  ListChecksIcon,
  ClipboardCheckIcon,
  TriangleAlertIcon,
} from "lucide-react"

import { Stats } from "@/components/blocks/stats-12/stats"
import { type CardData } from "@/components/blocks/stats-12/data"
import { Badge } from "@/components/reui/badge"

import type { QualityDetail } from "@/lib/quality-data"
import { summarizeMatrix, verdictBadge } from "./data"

// 四格统一用 ReUI stats-12 原版（与标准明细一致）：彩色描边图标 + 大数字 + 状态 Badge。
// 只换真数据，不改模板视觉；达标率放进 Badge，避免造 stats-18 那种 40 段条。

export function QualityOverview({ detail }: { detail: QualityDetail }) {
  const summary = summarizeMatrix(detail)
  const badge = verdictBadge(detail.verdict)
  const isFail = badge.label === "不合格"
  const passSamples = summary.passSamples
  const completedSamples = summary.samples - summary.pendingSamples
  const pendingSamples = summary.pendingSamples
  const passCells = summary.passCells
  const judgedCells = summary.measured - summary.undecidedCells
  const hasMeasured = summary.measured > 0
  const rate = (pass: number, total: number) =>
    total ? `${((pass / total) * 100).toFixed(1)}%` : "—"

  const cards: CardData[] = [
    {
      icon: <FlaskConicalIcon aria-hidden="true" />,
      iconBg: "text-blue-600 dark:text-blue-400",
      value: detail.entrustNo,
      label: "检测委托",
      info: (
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Badge variant={isFail ? "warning-light" : "success-light"}>
            {badge.label}
          </Badge>
          <span
            className="truncate text-xs text-muted-foreground"
            title={detail.sampleName || ""}
          >
            {detail.sampleName || "样品未登记"}
          </span>
        </div>
      ),
    },
    {
      icon: <ClipboardCheckIcon aria-hidden="true" />,
      iconBg: "text-emerald-600 dark:text-emerald-400",
      value: completedSamples ? `${passSamples} / ${completedSamples}` : "—",
      label: "样品合格",
      info: (
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Badge
            variant={
              pendingSamples > 0
                ? "info-light"
                : summary.failedSamples > 0
                  ? "warning-light"
                  : "success-light"
            }
          >
            {pendingSamples > 0
              ? `${pendingSamples} 个待出结果`
              : rate(passSamples, completedSamples)}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {pendingSamples > 0
              ? completedSamples
                ? `${passSamples}/${completedSamples} 已出结果合格`
                : "还没有实测结果"
              : summary.failedSamples > 0
                ? `${summary.failedSamples} 个样品有超标项`
                : "每个样品都在标准内"}
          </span>
        </div>
      ),
    },
    {
      icon: <ListChecksIcon aria-hidden="true" />,
      iconBg: "text-blue-600 dark:text-blue-400",
      value: `${passCells} / ${judgedCells}`,
      label: "实测值达标",
      info: (
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Badge
            variant={
              hasMeasured && summary.failCells > 0
                ? "warning-light"
                : "info-light"
            }
          >
            {hasMeasured && judgedCells
              ? rate(passCells, judgedCells)
              : hasMeasured
                ? "待判定"
                : "待出结果"}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {summary.itemCount} 项 / 已出 {summary.measured} 个实测值
            {summary.undecidedCells
              ? ` · ${summary.undecidedCells} 个未判定`
              : ""}
          </span>
        </div>
      ),
    },
    {
      icon: <TriangleAlertIcon aria-hidden="true" />,
      iconBg: "text-amber-600 dark:text-amber-400",
      value: summary.failCells,
      label: "超标",
      info: (
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Badge
            variant={
              !hasMeasured
                ? "info-light"
                : summary.failCells > 0
                  ? "warning-light"
                  : summary.undecidedCells > 0
                    ? "info-light"
                    : "success-light"
            }
          >
            {!hasMeasured
              ? "待出结果"
              : summary.failCells > 0
                ? "需复检"
                : summary.undecidedCells > 0
                  ? "未发现超标"
                  : "全部达标"}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {!hasMeasured
              ? "还没有实测值，暂不能判定"
              : summary.failCells > 0
                ? `涉及 ${summary.failedSamples} 个样品、${summary.failures.length} 项`
                : summary.undecidedCells > 0
                  ? `${summary.undecidedCells} 个实测值未判定`
                  : "全部在标准范围内"}
          </span>
        </div>
      ),
    },
  ]

  return <Stats cards={cards} />
}
