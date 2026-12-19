import { Frame, FramePanel } from "@/components/reui/frame"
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
 */
const BAR_TONES = [
  "bg-violet-500",
  "bg-amber-500",
  "bg-emerald-500",
  "bg-rose-500",
  "bg-cyan-500",
  "bg-indigo-500",
] as const

export function StandardsHealthBar({ summary }: { summary: LedgerSummary }) {
  const segments = summary.categoryDistribution.map((entry, index) => {
    const tone = BAR_TONES[index % BAR_TONES.length]
    return { label: entry.label, n: entry.count, className: tone, dot: tone }
  })
  const total = summary.total

  return (
    <Frame dense className="w-full">
      <FramePanel>
        <div className="flex flex-col items-stretch sm:flex-row">
          {/* 左侧：物资大类数（焊条/药芯焊丝），四卡未展示此口径 */}
          <div className="flex shrink-0 flex-col justify-center sm:basis-1/3 sm:pe-6">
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
            <div className="flex min-w-0 flex-col gap-1">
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
                <span
                  key={s.label}
                  className={`h-full ${s.className}`}
                  style={{ width: `${total > 0 ? (s.n / total) * 100 : 0}%` }}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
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
