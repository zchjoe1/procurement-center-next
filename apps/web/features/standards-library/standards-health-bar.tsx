import { Frame, FramePanel } from "@/components/reui/frame"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"

import type { LedgerSummary } from "@/components/blocks/solution-inventory-2/data"

/**
 * 标准库健康条：版式照 ReUI `solution-inventory-2` 原版 `StatsHeader`——
 * 左侧一个总数大数，竖分隔线，右侧计数 + 分段条 + 图例。
 * 配色用模板原色（emerald / destructive / violet），不自创。
 *
 * 口径 = 标准按材料类别分布（真实数据）：TOP 4 类别 + 其他。
 * 四卡已展示总数/生效/可比对/废止，长条换类别维度，避免数据重复、信息零增量。
 * 配色用 dashboard-4 原版六色轮转（避开 blue），不自创 hex。
 * 分段条用原生 Progress：轨道透明、指示条撑满。
 */
const BAR_TONES = [
  "**:data-[slot=progress-indicator]:bg-violet-500",
  "**:data-[slot=progress-indicator]:bg-amber-500",
  "**:data-[slot=progress-indicator]:bg-emerald-500",
  "**:data-[slot=progress-indicator]:bg-rose-500",
  "**:data-[slot=progress-indicator]:bg-cyan-500",
  "**:data-[slot=progress-indicator]:bg-indigo-500",
] as const

const BAR_DOTS = [
  "bg-violet-500",
  "bg-amber-500",
  "bg-emerald-500",
  "bg-rose-500",
  "bg-cyan-500",
  "bg-indigo-500",
] as const

const SEGMENT_BAR =
  "min-w-0 **:data-[slot=progress-track]:h-1.5 **:data-[slot=progress-track]:rounded-full **:data-[slot=progress-track]:bg-transparent **:data-[slot=progress-indicator]:rounded-full"

export function StandardsHealthBar({ summary }: { summary: LedgerSummary }) {
  const segments = summary.categoryDistribution.map((entry, index) => {
    const tone = index % BAR_TONES.length
    return {
      label: entry.label,
      n: entry.count,
      indicator: BAR_TONES[tone],
      dot: BAR_DOTS[tone],
    }
  })
  const total = segments.reduce((sum, s) => sum + s.n, 0)

  return (
    <Frame dense className="w-full">
      <FramePanel>
        <div className="flex flex-col items-stretch sm:flex-row">
          {/* 手机端：一行双指标，避免两栏堆叠后「物资大类 2」与「材料类别」粘连 */}
          <div className="grid grid-cols-[1fr_1px_1fr] items-center gap-x-3 border-b border-border pb-2.5 sm:hidden">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-muted-foreground text-xs">物资大类</span>
              <span className="text-foreground text-2xl font-semibold tabular-nums">
                {summary.categoryCount.toLocaleString("zh-CN")}
              </span>
            </div>
            <div className="h-9 w-px bg-border" />
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-muted-foreground text-xs">材料类别</span>
              <div>
                <span className="text-foreground text-2xl font-semibold tabular-nums">
                  {summary.subcategoryCount.toLocaleString("zh-CN")}
                </span>{" "}
                <span className="text-muted-foreground text-xs">个类别</span>
              </div>
            </div>
          </div>

          {/* 左侧：物资大类数（焊条/药芯焊丝），四卡未展示此口径 */}
          <div className="hidden shrink-0 flex-col justify-center sm:flex sm:basis-1/3 sm:pe-6">
            <span className="text-muted-foreground text-xs">物资大类</span>
            <span className="text-foreground mt-1 text-2xl font-semibold tabular-nums">
              {summary.categoryCount.toLocaleString("zh-CN")}
            </span>
          </div>

          <Separator
            orientation="vertical"
            className="hidden self-stretch sm:block"
          />

          {/* 右侧：类别数 + 类别分布条 + 图例。
              顶部小标签与左侧「覆盖物料」对齐，避免宽屏下两栏错位。 */}
          <div className="flex flex-1 flex-col justify-center gap-2 sm:ps-6">
            <div className="hidden min-w-0 flex-col gap-1 sm:flex">
              <span className="text-muted-foreground text-xs">材料类别</span>
              <div>
                <span className="text-foreground text-xl font-semibold tabular-nums">
                  {summary.subcategoryCount.toLocaleString("zh-CN")}
                </span>{" "}
                <span className="text-muted-foreground text-xs">个类别</span>
              </div>
            </div>

            <div
              className="bg-muted flex h-1.5 w-full items-center gap-0.5 overflow-hidden rounded-full"
              role="img"
              aria-label={`标准类别分布：${segments.map((s) => `${s.label} ${s.n}`).join("，")}`}
            >
              {segments.map((s) => (
                <Progress
                  key={s.label}
                  value={100}
                  aria-hidden="true"
                  className={`${SEGMENT_BAR} ${s.indicator}`}
                  style={{ flex: `${total > 0 ? s.n : 0} 1 0%` }}
                />
              ))}
            </div>

            <div className="grid grid-cols-3 items-center gap-x-3 gap-y-1.5 text-xs sm:flex sm:flex-wrap sm:gap-x-5">
              {segments.map((s) => (
                <div
                  key={s.label}
                  className="text-muted-foreground inline-flex items-center gap-1.5"
                >
                  <span
                    className={`inline-block size-2 rounded-full ${s.dot}`}
                    aria-hidden="true"
                  />
                  <span>
                    {s.label}:{" "}
                    <span className="text-foreground font-semibold tabular-nums">
                      {s.n.toLocaleString("zh-CN")}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </FramePanel>
    </Frame>
  )
}
