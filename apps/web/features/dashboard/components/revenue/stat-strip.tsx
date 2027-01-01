import { type ReactNode } from "react"
import {
  CalendarDaysIcon,
  LayersIcon,
  TrendingUp,
  WalletIcon,
} from "lucide-react"

import { IconTile } from "@/components/reui/icon-tile"

import {
  type ChartSource,
  type PlanFilter,
} from "./data"
import {
  DEMO_SOURCE,
  cagrOf,
  formatMoney,
  formatMonth,
  formatPercent,
  mixOf,
  type MonthPoint,
} from "./model"
import { PlanLogo, GrowthBadge } from "./value-faces"

function Stat({
  label,
  icon,
  value,
  meta,
}: {
  label: string
  icon: ReactNode
  value: string
  meta: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 text-center @[41rem]:py-(--frame-panel-py) @[41rem]:not-first:border-s @[41rem]:not-first:ps-6 @[41rem]:not-last:pe-6">
      <dt className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <IconTile variant="outline" size="xs" aria-hidden="true">
          {icon}
        </IconTile>
        <span className="min-w-0 text-center">{label}</span>
      </dt>
      <dd className="flex min-w-0 flex-col gap-2">
        <span className="text-2xl leading-none font-semibold tracking-tight whitespace-nowrap tabular-nums">
          {value}
        </span>
        <span className="flex h-6 min-w-0 items-center justify-center gap-1.5 text-xs text-muted-foreground">
          {meta}
        </span>
      </dd>
    </div>
  )
}

/** The first two figures follow the hovered or selected month; the others
 *  describe the range in view. `prior` comes from the full history. */
export function StatStrip({
  series,
  point,
  prior,
  filter,
  source = DEMO_SOURCE,
}: {
  series: MonthPoint[]
  point: MonthPoint | undefined
  prior: MonthPoint | undefined
  filter: PlanFilter
  source?: ChartSource
}) {
  const zh = source.locale === "zh"
  const yearMode = source.granularity === "year"
  const open = series.find((item) => item.month === source.openMonth)
  const cagr = cagrOf(series)
  const mix = point ? mixOf(point.month, source) : []
  const lead = mix.find((row) => row.plan.id === filter) ?? mix[0]
  const firstPoint = series[0]
  // 年模式没有「预计月」概念：demo 的第 3 卡（预计）在真数据下本就隐藏，
  // 用当前视图年份的真实年均值补回，凑齐与原版一致的 4 张卡。
  const yearAvg = series.length
    ? series.reduce((sum, item) => sum + item.value, 0) / series.length
    : 0
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 @[41rem]:-my-(--frame-panel-py) @[41rem]:grid-cols-4 @[41rem]:gap-0">
      <Stat
        icon={<WalletIcon />}
        label={
          !point
            ? zh
              ? yearMode
                ? "年度采购额"
                : "采购额"
              : "Revenue"
            : zh
              ? point.month === source.openMonth
                ? `${formatMonth(point.month, source)} 至今`
                : `${formatMonth(point.month, source)}采购额`
              : point.month === source.openMonth
                ? `${formatMonth(point.month)} to Date`
                : `${formatMonth(point.month)} Revenue`
        }
        value={point ? formatMoney(point.value, source) : "—"}
        meta={
          !point ? (
            <span className="truncate">{zh ? "暂无数据" : "No data"}</span>
          ) : zh && point.yoy !== undefined ? (
            <>
              <GrowthBadge growth={point.yoy} />
              <span className="truncate">{yearMode ? "较上年" : "较去年同月"}</span>
            </>
          ) : point.growth === undefined || !prior ? (
            zh ? (yearMode ? "首个年份" : "首个月份") : "Earliest month shown"
          ) : (
            <>
              <GrowthBadge growth={point.growth} />
              {/* The open month's change reads off its forecast; "est. m/m"
                  says so in the 133px this cell has in a 1280px window. */}
              <span className="truncate">
                {zh
                  ? point.forecast === undefined
                    ? `较${formatMonth(prior.month, source)}`
                    : "预估环比"
                  : point.forecast === undefined
                    ? `vs ${formatMonth(prior.month)}`
                    : "est. m/m"}
              </span>
            </>
          )
        }
      />
      <Stat
        icon={<LayersIcon />}
        label={
          filter === "all"
            ? zh ? "主力品类" : "Top Plan"
            : zh ? "品类占比" : "Plan Share"
        }
        value={lead ? formatPercent(lead.share) : "—"}
        meta={
          lead ? (
            <>
              <PlanLogo plan={lead.plan} />
              <span className="truncate">{lead.plan.name}</span>
            </>
          ) : (
            <span className="truncate">{zh ? "暂无数据" : "No data"}</span>
          )
        }
      />
      {yearMode ? (
        <Stat
          icon={<CalendarDaysIcon />}
          label={zh ? "年均采购额" : "Yearly Average"}
          value={series.length ? formatMoney(yearAvg, source) : "—"}
          meta={
            <span className="truncate">
              {series.length
                ? zh
                  ? `近 ${series.length} 年均值`
                  : `Avg over ${series.length} years`
                : zh
                  ? "暂无数据"
                  : "No data"}
            </span>
          }
        />
      ) : open?.forecast !== undefined && open.growth !== undefined ? (
        <Stat
          icon={<CalendarDaysIcon />}
          label={
            zh
              ? `${formatMonth(source.openMonth ?? source.defaultMonth, source)}预计`
              : `${formatMonth(source.openMonth ?? source.defaultMonth)} Forecast`
          }
          value={formatMoney(open.forecast, source)}
          meta={
            <>
              <GrowthBadge growth={open.growth} />
              {/* The label names the month, so month on month is enough.
                  "m/m" is 25px beside the badge in a 109px inner cell at
                  1280px; "MoM" is 0.4px too wide there and "vs Oct" 8px. */}
              <span className="truncate">m/m</span>
            </>
          }
        />
      ) : null}
      <Stat
        icon={<TrendingUp />}
        label={zh ? (yearMode ? "年均增长" : "月度环比") : "Monthly Growth"}
        value={cagr === undefined ? "n/a" : formatPercent(cagr, true)}
        meta={
          <span className="truncate">
            {firstPoint
              ? zh
                ? `自 ${formatMonth(firstPoint.month, source)} 起复合增长`
                : `Compound since ${formatMonth(firstPoint.month)}`
              : zh
                ? "暂无数据"
                : "No data"}
          </span>
        }
      />
    </dl>
  )
}
