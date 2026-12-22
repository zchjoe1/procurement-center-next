"use client"

import {
  FlaskConicalIcon,
  ListChecksIcon,
  ClipboardCheckIcon,
  TriangleAlertIcon,
} from "lucide-react"

import { Badge } from "@/components/reui/badge"
import { KpiCard } from "@/features/suppliers/kpi-card"

import type { QualityDetail } from "@/lib/quality-data"
import { summarizeMatrix, verdictBadge } from "./data"

// 四格与标准明细共用 KpiCard（语义色卡）：彩色图标 + 语义色数字 + 脚注 Badge/说明。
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

  return (
    <div className="no-scrollbar flex snap-x snap-mandatory scroll-smooth items-stretch gap-4 overflow-x-auto sm:grid sm:grid-cols-2 sm:snap-none lg:grid-cols-4 sm:overflow-visible">
      <KpiCard
        className="w-72 shrink-0 snap-start sm:w-full"
        label="检测委托"
        icon={<FlaskConicalIcon />}
        tone="muted"
        value={
          <span
            className="block truncate text-base sm:text-[21px]"
            title={detail.entrustNo}
          >
            {detail.entrustNo}
          </span>
        }
      >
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
      </KpiCard>

      <KpiCard
        className="w-72 shrink-0 snap-start sm:w-full"
        label="样品合格"
        icon={<ClipboardCheckIcon />}
        tone={pendingSamples > 0 || summary.failedSamples > 0 ? "warning" : "success"}
        value={completedSamples ? `${passSamples} / ${completedSamples}` : "—"}
      >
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
      </KpiCard>

      <KpiCard
        className="w-72 shrink-0 snap-start sm:w-full"
        label="实测值达标"
        icon={<ListChecksIcon />}
        tone={hasMeasured && summary.failCells > 0 ? "warning" : "info"}
        value={`${passCells} / ${judgedCells}`}
      >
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
      </KpiCard>

      <KpiCard
        className="w-72 shrink-0 snap-start sm:w-full"
        label="超标"
        icon={<TriangleAlertIcon />}
        tone={summary.failCells > 0 ? "destructive" : "warning"}
        value={summary.failCells}
      >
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
      </KpiCard>
    </div>
  )
}
