import { cn } from "cn"

import { METRICS, type MetricKey } from "./data"
import { formatHeadline, type ValueUnit } from "./format"
import { type Summary } from "./series"
import { CAP_TRUNCATE, ChangeBadge, Fact } from "./value-faces"

/** 2×2 网格的分隔线；到 @xl 变成一行四列。 */
const DIVIDERS = [
  "",
  "border-s",
  "border-t @xl:border-s @xl:border-t-0",
  "border-s border-t @xl:border-t-0",
]

/** 每个指标一格，按下去就画它；空指标显示「—」，不可点、不造数。 */
export function MetricTiles({
  active,
  summaries,
  onSelect,
  unit = "$",
  hideEmpty = false,
}: {
  active: MetricKey
  summaries: Record<MetricKey, Summary | null>
  onSelect: (metric: MetricKey) => void
  unit?: ValueUnit
  /** 隐藏无口径的指标格（如采购分析里的活跃用户/p95），只留有真值的。 */
  hideEmpty?: boolean
}) {
  // 采购分析只需有真值的指标；demo / 其他页面保持四格原样。
  const visible = hideEmpty
    ? METRICS.filter((metric) => summaries[metric.key] !== null)
    : METRICS
  const compact = hideEmpty && visible.length <= 2
  return (
    <div
      role="group"
      aria-label="指标"
      className={cn(
        "relative -mx-(--frame-panel-px) -my-(--frame-panel-py) grid auto-rows-fr grid-cols-2",
        !compact && "@xl:grid-cols-4"
      )}
    >
      {visible.map((metric, position) => {
        const summary = summaries[metric.key]
        const pressed = metric.key === active
        return (
          <button
            key={metric.key}
            type="button"
            aria-pressed={pressed}
            disabled={summary === null}
            onClick={() => onSelect(metric.key)}
            className={cn(
              "hover:bg-muted/40 focus-visible:ring-ring/50 flex min-w-0 flex-col items-start gap-2.5 px-(--frame-panel-px) py-(--frame-panel-py) text-start transition-colors outline-none focus-visible:z-10 focus-visible:ring-[3px] focus-visible:ring-inset",
              compact ? (position === 1 ? "border-s" : "") : DIVIDERS[position]
            )}
          >
            <span className="flex h-5 w-full min-w-0 items-center">
              <span
                className={cn(
                  CAP_TRUNCATE,
                  "min-w-0 text-sm transition-colors",
                  pressed ? "text-foreground" : "text-muted-foreground"
                )}
              >
                {metric.label}
              </span>
            </span>
            <span className="text-2xl leading-none font-semibold tracking-tight tabular-nums">
              {summary
                ? formatHeadline(metric.key, summary.value, unit)
                : "—"}
            </span>
            {/* 徽章在前，标签在任何卡宽下都守住自己的一行。 */}
            <span className="flex h-5 min-w-0 items-center gap-1.5">
              {summary ? (
                <>
                  <ChangeBadge summary={summary} />
                  {summary.comparable === false ? null : (
                    <Fact className="text-muted-foreground min-w-0 text-xs whitespace-nowrap tabular-nums">
                      较 {formatHeadline(metric.key, summary.previous, unit)}
                      <span className="sr-only">上期</span>
                    </Fact>
                  )}
                </>
              ) : (
                <Fact className="text-muted-foreground min-w-0 text-xs">
                  暂无数据
                </Fact>
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}
