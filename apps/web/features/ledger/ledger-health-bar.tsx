import { Frame, FramePanel } from "@/components/reui/frame"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"

import type { LedgerSummary } from "@/lib/ledger-data"
import { CONTRACT_HEALTH_SEGMENTS } from "./ledger-status-style"
import { formatAmount } from "./ledger-stats"

/** 分段条用原生 Progress：轨道透明、指示条撑满，色相走模板原色。 */
const SEGMENT_BAR =
  "min-w-0 **:data-[slot=progress-track]:h-1.5 **:data-[slot=progress-track]:rounded-full **:data-[slot=progress-track]:bg-transparent **:data-[slot=progress-indicator]:rounded-full"

/**
 * 台账合同健康条：版式照 ReUI `solution-inventory-2` 的 `StatsHeader`——
 * 左侧一个大数，竖分隔线，右侧总数 + 分段条 + 图例。色值走共享语义映射
 * （`ledger-status-style.ts`），与表格/手机卡片徽章一致。
 *
 * 口径 = 合同按状态分布（真实数据）：生效 / 审批通过 / 审批中 / 其他。
 * 原版是库存的 in/low/out 三段，台账有 7 种状态，故取前三种 + 其余归「其他」。
 * 左右大数用「合同均额 / 状态种类」——四卡已有合同总金额和份数，不再重复。
 */
export function LedgerHealthBar({ summary }: { summary: LedgerSummary }) {
  const byCode = new Map(summary.contractByStatus.map((row) => [row.code, row.n]))
  const namedSegments = CONTRACT_HEALTH_SEGMENTS.filter((s) => s.code !== "other")
  const named = namedSegments.reduce((sum, s) => sum + (byCode.get(s.code) ?? 0), 0)
  const other = Math.max(0, summary.contracts.n - named)
  const all = CONTRACT_HEALTH_SEGMENTS.map((s) => ({
    ...s,
    n: s.code === "other" ? other : (byCode.get(s.code) ?? 0),
  }))
  const total = all.reduce((sum, s) => sum + s.n, 0)
  // 合同均额 = 合同总金额 / 合同份数（真实可算，四卡未展示此口径）
  const average = formatAmount(
    summary.contracts.n > 0
      ? Math.round(summary.contracts.amountCents / summary.contracts.n)
      : 0
  )

  return (
    <Frame dense className="w-full">
      <FramePanel>
        <div className="flex flex-col items-stretch sm:flex-row">
          {/* 手机端：一行双指标，避免两栏堆叠后「合同均额」与「合同状态」粘连 */}
          <div className="grid grid-cols-[1fr_1px_1fr] items-center gap-x-3 border-b border-border pb-2.5 sm:hidden">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-muted-foreground text-xs">合同均额</span>
              <span className="text-foreground text-2xl font-semibold tabular-nums">
                {average.value} {average.unit}
              </span>
            </div>
            <div className="h-9 w-px bg-border" />
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-muted-foreground text-xs">合同状态</span>
              <div>
                <span className="text-foreground text-2xl font-semibold tabular-nums">
                  {all.length}
                </span>{" "}
                <span className="text-muted-foreground text-xs">种状态</span>
              </div>
            </div>
          </div>

          {/* 左侧：合同均额，对应原版 Total Stock Value */}
          <div className="hidden shrink-0 flex-col justify-center sm:flex sm:basis-1/3 sm:pe-6">
            <span className="text-muted-foreground text-xs">合同均额</span>
            <span className="text-foreground mt-1 text-2xl font-semibold tabular-nums">
              {average.value} {average.unit}
            </span>
          </div>

          <Separator
            orientation="vertical"
            className="hidden self-stretch sm:block"
          />

          {/* 右侧：状态种类 + 状态分段条 + 图例。
              顶部小标签与左侧「合同均额」对齐，让两栏大数落在同一水平线——
              宽屏下两栏各自居中会让右侧大数顶到标签行、看着挤。 */}
          <div className="flex flex-1 flex-col justify-center gap-2 sm:ps-6">
            <div className="hidden min-w-0 flex-col gap-1 sm:flex">
              <span className="text-muted-foreground text-xs">合同状态</span>
              <div>
                <span className="text-foreground text-xl font-semibold tabular-nums">
                  {all.length}
                </span>{" "}
                <span className="text-muted-foreground text-xs">种状态</span>
              </div>
            </div>

            <div
              className="bg-muted flex h-1.5 w-full items-center gap-0.5 overflow-hidden rounded-full"
              role="img"
              aria-label={`合同状态分布：${all.map((s) => `${s.label} ${s.n}`).join("，")}`}
            >
              {all.map((s) => (
                <Progress
                  key={s.label}
                  value={100}
                  aria-hidden="true"
                  className={`${SEGMENT_BAR} ${s.indicator}`}
                  style={{ flex: `${total > 0 ? s.n : 0} 1 0%` }}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:gap-x-5">
              {all.map((s) => (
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
