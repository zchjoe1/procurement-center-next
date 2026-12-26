"use client"

/**
 * 报表中心 · 日报：用老项目（public/js/views/reports.js）的行情口径，
 * 装进报表页现有的模版里 —— 一张卡：标题 + 四板块卡 + 工具条 + 明细表 + 合计 + 分页。
 * 四板块与表格读同一份 QuoteRow，点卡片即筛板块，卡片数字和表格不会打架。
 */
// Reads live table instances, which React Compiler cannot track.
"use no memo"

import { useCallback, useMemo, useState } from "react"
import { toPng } from "html-to-image"
import { toast } from "sonner"
import {
  DataGrid,
  dataGridFeatures,
  type DataGridTableInstance,
} from "@/components/reui/data-grid/data-grid"
import { Filters } from "@/components/reui/filters/filters"
import {
  createFilterQuery,
  createFilterRule,
  flattenFilterConditions,
} from "@/components/reui/filters/filters-query"
import type { FilterField, FilterQuery } from "@/components/reui/filters/filters-types"
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import {
  DataGridTable,
  DataGridTableFootRow,
  DataGridTableFootRowCell,
} from "@/components/reui/data-grid/data-grid-table"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import {
  useTable,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table"
import { cn } from "cn"
import {
  Boxes,
  Coins,
  DownloadIcon,
  Factory,
  FileText,
  ListFilterPlus,
  TrendingUp,
  XIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import { IconPlaceholder } from "@/components/blocks/data-grid-advanced-2/icon-placeholder"
import { useIsMobile } from "@/hooks/use-mobile"

import { MobileQuoteList } from "./mobile-quote-list"
import { quoteColumns } from "./quote-columns"
import { QuoteImage, QUOTE_IMAGE_ID, QUOTE_IMAGE_STYLE_PROPERTIES } from "./quote-image"
import {
  buildGroups,
  groupKeyOf,
  GROUP_LABEL,
  GROUP_ORDER,
  inventoryRunway,
  quoteDirectionCounts,
  type QuoteGroupKey,
  type QuoteGroupSummary,
  type QuoteRow,
} from "./quote-data"

const ALL = "all"
const PAGE_SIZES = [15, 30, 50]

/** 四板块图标；桌面端卡片配色见 GROUP_TONE，表格仍走涨跌语义色。 */
const GROUP_ICON: Record<QuoteGroupKey, typeof Coins> = {
  spot: Coins,
  steel: Factory,
  fut: TrendingUp,
  inv: Boxes,
}

/**
 * 桌面端四卡的低饱和装饰色：紫 / 琥珀 / 蓝 / 青。
 * 刻意避开红绿——红绿只留给涨跌数字与分布条，避免把板块误读成涨跌或合格。
 * 仅作用于 @md/regions 桌面容器，手机端横滑卡与导出图片不受影响。
 */
const GROUP_TONE: Record<QuoteGroupKey, string> = {
  spot: "[--card-tone:var(--color-violet-600)] dark:[--card-tone:var(--color-violet-400)]",
  steel: "[--card-tone:var(--color-amber-600)] dark:[--card-tone:var(--color-amber-400)]",
  fut: "[--card-tone:var(--color-blue-600)] dark:[--card-tone:var(--color-blue-400)]",
  inv: "[--card-tone:var(--color-cyan-600)] dark:[--card-tone:var(--color-cyan-400)]",
}

const FILTER_OPTIONS = [
  { value: ALL, label: "全部板块" },
  ...GROUP_ORDER.map((key) => ({ value: key, label: GROUP_LABEL[key] })),
]

function amount(value: number, whole = false) {
  return value.toLocaleString("zh-CN", {
    maximumFractionDigits: whole || Number.isInteger(value) ? 0 : 1,
  })
}

function pctText(value: number) {
  if (Math.abs(value) < 0.005) return "0.00%"
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`
}

const SHORT_NAME: Record<string, string> = {
  "1#铜": "铜",
  A00铝: "铝",
  "1#镍": "镍",
  金属铬: "铬",
  螺纹钢主连: "螺纹",
  焦炭主连: "焦炭",
  铁矿石主连: "铁矿",
  "螺纹钢(天津)": "螺纹(津)",
  "螺纹钢(成都)": "螺纹(蓉)",
  盘条H08A: "H08A",
  "盘条H08A(Y)": "H08A(Y)",
}

function shortName(name: string) {
  return SHORT_NAME[name] ?? name
}

/**
 * 结论卡：主数字回答「这个板块今天怎么样」，不是复述第一行原始数。
 * 文案与配对品种在这里算，UI 只负责排布；导出图片版不读这段，版式不变。
 */
type Conclusion = {
  headline: string
  caption: string
  foot: string
  showSplit: boolean
  tone: "foreground" | "muted" | "success" | "destructive"
}

const TONE_CLASS: Record<Conclusion["tone"], string> = {
  foreground: "text-foreground",
  muted: "text-muted-foreground",
  success: "text-success",
  destructive: "text-destructive",
}

function conclusionOf(summary: QuoteGroupSummary, own: QuoteRow[]): Conclusion {
  const withPrev = own.filter((row) => row.hasPrev)
  const avg = pctText(summary.avgPct)

  // 库存是存量不是报价：主角是合计与可用天数，单品只做脚注。
  if (summary.key === "inv") {
    const runway = inventoryRunway(own)
    const shortest = own
      .filter((row) => row.dailyUseT !== null && row.dailyUseT > 0)
      .map((row) => ({ name: shortName(row.name), days: row.price / row.dailyUseT! }))
      .sort((a, b) => a.days - b.days)[0]
    return {
      headline: runway.stockT > 0 ? `${amount(runway.stockT, true)} 吨` : "—",
      caption: runway.days !== null ? `可用 ${runway.days.toFixed(1)} 天` : "缺上月出库，算不出天数",
      foot: shortest ? `${shortest.name} 仅 ${shortest.days.toFixed(1)} 天` : `${summary.count} 项在手`,
      showSplit: false,
      tone: "foreground",
    }
  }

  // 没有昨日价就把「没数据」说清楚，不写成「无涨跌」。
  if (summary.key === "steel" && withPrev.length === 0) {
    return {
      headline: summary.count ? `${summary.count} 项无昨日价` : "—",
      caption: "只有今日报价，涨跌无从算起",
      foot: summary.lead ? `今日 ${amount(summary.lead.price)} · ${summary.lead.name}` : "—",
      showSplit: false,
      tone: "muted",
    }
  }

  const fallingAll = summary.count > 0 && summary.down === summary.count
  const risingAll = summary.count > 0 && summary.up === summary.count
  const headline =
    summary.count === 0
      ? "—"
      : fallingAll
        ? `${summary.count} 项全跌`
        : risingAll
          ? `${summary.count} 项全涨`
          : `${summary.up} 涨 ${summary.down} 跌`
  const topTwo = withPrev
    .slice(0, 2)
    .map((row) => `${shortName(row.name)} ${pctText(row.pct)}`)
    .join(" / ")

  return {
    headline,
    caption: `元/吨 · ${topTwo || "暂无昨日价"}`,
    foot: withPrev.length ? `均 ${avg}` : "暂无昨日价",
    showSplit: withPrev.length > 0,
    tone: fallingAll ? "success" : risingAll ? "destructive" : "foreground",
  }
}

/** 涨跌分布条：涨红跌绿，长度按品种数占比，和四卡底部的计数同源。
 *  每段走原生 Progress：轨道透明、指示条撑满。 */
const SPLIT_BAR =
  "min-w-1.5 **:data-[slot=progress-track]:h-1.5 **:data-[slot=progress-track]:rounded-full **:data-[slot=progress-track]:bg-transparent **:data-[slot=progress-indicator]:rounded-full"

function DirectionSplit({ summary }: { summary: QuoteGroupSummary }) {
  const rising = summary.up
  const falling = summary.down
  return (
    <span
      aria-hidden="true"
      className="bg-muted-foreground/15 flex h-1.5 w-full gap-0.5 rounded-full"
    >
      {rising > 0 ? (
        <Progress
          value={100}
          aria-hidden="true"
          className={`${SPLIT_BAR} **:data-[slot=progress-indicator]:bg-destructive/80`}
          style={{ flex: `${rising} 1 0%` }}
        />
      ) : null}
      {falling > 0 ? (
        <Progress
          value={100}
          aria-hidden="true"
          className={`${SPLIT_BAR} **:data-[slot=progress-indicator]:bg-success/80`}
          style={{ flex: `${falling} 1 0%` }}
        />
      ) : null}
    </span>
  )
}

function GroupCards({
  groups,
  rows,
  active,
  onChange,
}: {
  groups: QuoteGroupSummary[]
  rows: QuoteRow[]
  active: string
  onChange: (value: string) => void
}) {
  return (
    <div className="@container/regions border-b px-(--frame-panel-header-px) py-2">
      <ToggleGroup
        multiple={false}
        variant="outline"
        value={[active]}
        onValueChange={(value: string[]) => {
          const next = value[0]
          // 再点一次同一张卡 = 取消筛选，回到全部（原版区域卡同此行为）。
          onChange(next && next !== active ? next : ALL)
        }}
        aria-label="按板块筛选"
        className="no-scrollbar max-@md/regions:-m-1 max-@md/regions:p-1 flex w-full snap-x snap-mandatory items-stretch gap-2 overflow-x-auto @md/regions:grid @md/regions:grid-cols-2 @md/regions:overflow-visible @3xl/regions:grid-cols-4"
      >
        {groups.map((summary) => {
          const Icon = GROUP_ICON[summary.key]
          const own = rows.filter((row) => groupKeyOf(row) === summary.key)
          const conclusion = conclusionOf(summary, own)
          return (
            <ToggleGroupItem
              key={summary.key}
              value={summary.key}
              aria-label={`${summary.label}：${conclusion.headline}，${conclusion.caption}`}
              className={`${GROUP_TONE[summary.key]} data-pressed:border-[color-mix(in_oklab,var(--card-tone)_45%,var(--border))] @md/regions:bg-[color-mix(in_oklab,var(--card-tone)_7%,var(--background))] dark:@md/regions:bg-[color-mix(in_oklab,var(--card-tone)_12%,var(--background))] @md/regions:hover:bg-[color-mix(in_oklab,var(--card-tone)_12%,var(--background))] @md/regions:data-pressed:bg-[color-mix(in_oklab,var(--card-tone)_17%,var(--background))] h-auto w-64 min-w-0 snap-start flex-col items-stretch justify-start gap-2 p-3 text-start font-normal whitespace-normal @md/regions:w-auto`}
            >
              <span className="flex flex-col gap-1">
                <span className="flex h-6 min-w-0 items-center gap-2">
                  {/* 图标砖随板块装饰色派生浅底与内框；涨跌语义仍只由数字与分布条表达。 */}
                  <IconTile variant="soft" size="xs" className="text-[var(--card-tone)]" aria-hidden="true">
                    <Icon />
                  </IconTile>
                  <span className="text-foreground truncate text-sm font-medium">
                    {summary.label}
                  </span>
                  <span className="text-muted-foreground ms-auto shrink-0 text-xs tabular-nums">
                    {summary.count === 0
                      ? "未录入"
                      : summary.stale
                        ? `${summary.count} 项 · 停 ${summary.asOf.slice(5)}`
                        : `${summary.count} 项`}
                  </span>
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span
                    className={`${TONE_CLASS[conclusion.tone]} truncate text-lg/6 font-semibold tracking-tight tabular-nums`}
                  >
                    {conclusion.headline}
                  </span>
                  <span className="text-muted-foreground truncate text-xs">
                    {conclusion.caption}
                  </span>
                </span>
              </span>
              <span className="flex flex-col gap-1.5">
                {/* 没有昨日价就不画空轨，但保留等高占位，四张卡仍然齐平。 */}
                <span className="h-1.5 w-full">
                  {conclusion.showSplit ? <DirectionSplit summary={summary} /> : null}
                </span>
                <span className="text-muted-foreground flex h-4 min-w-0 items-center text-xs">
                  <span className="truncate">{conclusion.foot}</span>
                </span>
              </span>
            </ToggleGroupItem>
          )
        })}
      </ToggleGroup>
    </div>
  )
}

/** 合计行：品种数、涨跌家数、平均涨跌幅，跟着筛选结果走。 */
function TotalsRow({
  table,
  rows,
}: {
  table: DataGridTableInstance<QuoteRow>
  rows: QuoteRow[]
}) {
  const { up, down, avgPct } = quoteDirectionCounts(rows)

  const cell = (columnId: string) => {
    if (columnId === "name") {
      return (
        <span className="flex min-w-0 items-baseline gap-1.5">
          <span className="text-foreground text-[13px] font-semibold">
            合计
          </span>
          <span className="text-foreground/70 text-xs tabular-nums">
            {rows.length} 项
          </span>
        </span>
      )
    }
    // 涨跌与涨跌幅已合成一列：上行涨跌家数、下行平均涨跌幅，跟数据行同构。
    if (columnId === "delta") {
      return (
        <span className="flex flex-col items-end leading-tight">
          <span className="text-[13px] font-semibold tabular-nums">
            <span className="text-destructive">{up}</span> 涨 /{" "}
            <span className="text-success">{down}</span> 跌
          </span>
          <span className="text-foreground/70 text-xs tabular-nums">
            {/* 四舍五入到 0 的别写成「−0.00%」 */}
            均 {Math.abs(avgPct) < 0.005 ? "0.00" : `${avgPct > 0 ? "+" : ""}${avgPct.toFixed(2)}`}%
          </span>
        </span>
      )
    }
    return null
  }

  const ordered = [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ]

  return (
    <DataGridTableFootRow>
      {ordered.map((column) => (
        <DataGridTableFootRowCell
          key={column.id}
          className={cn(
            "text-foreground",
            ["price", "delta", "pct", "trend"].includes(column.id) &&
              "text-end"
          )}
        >
          {cell(column.id)}
        </DataGridTableFootRowCell>
      ))}
    </DataGridTableFootRow>
  )
}

/**
 * 导出竖版深色长图（390 逻辑宽 × 3 倍 = 1170 宽）。
 *
 * ⛔ 用 html-to-image 截「图版节点」而不是当前页面：
 *    页面是白底交互表（可排序/筛选/横滚），截图给领导既不深色也不是竖版。
 * ⛔ skipFonts: 中文字形来自系统字体（PingFang/雅黑），把 web font 内联进去
 *    只会更慢、且任一 woff2 拉不到就整张失败。
 * ⛔ 不吞异常：失败必须抛给调用方 toast，否则就是「点了没反应」的静默失败。
 */
async function exportImage(quoteDate: string) {
  const node = document.getElementById(QUOTE_IMAGE_ID)
  if (!node) throw new Error("图版未挂载，请刷新后重试")
  const dataUrl = await toPng(node, {
    pixelRatio: 3,
    skipFonts: true,
    backgroundColor: "#080b14",
    // 只序列化图版用得到的样式属性：不传时每节点写全部 373 个计算样式，序列化 SVG
    // 实测 2,774,094 字节；传白名单后 923,669 字节（-67%）。清单与忽略条件见 quote-image.tsx。
    includeStyleProperties: [...QUOTE_IMAGE_STYLE_PROPERTIES],
  })
  const link = document.createElement("a")
  link.href = dataUrl
  link.download = `行情日报-${quoteDate || "未同步"}.png`
  link.click()
}

export function QuoteReport({
  rows,
  quoteDate,
}: {
  /** 真实同步来的行情行（lib/market-quotes.ts），空数组 = 还没同步过 */
  rows: QuoteRow[]
  /** 数据业务日；空串表示库里没有数据 */
  quoteDate: string
}) {
  const [search, setSearch] = useState("")
  const [group, setGroup] = useState<string>(ALL)
  const [sorting, setSorting] = useState<SortingState>([])
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: PAGE_SIZES[0],
  })
  const [exporting, setExporting] = useState(false)
  const isMobile = useIsMobile(640)

  const groups = useMemo(() => buildGroups(rows), [rows])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return rows.filter((row) => {
      if (group !== ALL && row.category !== GROUP_LABEL[group as QuoteGroupKey]) return false
      if (query && !row.search.includes(query)) return false
      return true
    })
  }, [rows, search, group])

  const table = useTable({
    features: dataGridFeatures,
    data: filtered,
    columns: quoteColumns,
    getRowId: (row) => row.id,
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
  })

  // 板块筛选改由 ReUI filters 承载（原来是手拼 Select + 清空按钮）。
  const filterFields = useMemo<FilterField[]>(
    () => [
      {
        id: "group",
        label: "板块",
        type: "select",
        options: FILTER_OPTIONS.filter((option) => option.value !== ALL),
      },
    ],
    []
  )

  const filterQuery = useMemo<FilterQuery>(
    () =>
      createFilterQuery(
        group !== ALL
          ? [createFilterRule({ id: "group", path: ["group"], operator: "is", value: group })]
          : []
      ),
    [group]
  )

  const handleFilterChange = useCallback((next: FilterQuery) => {
    const conditions = flattenFilterConditions(next)
    const value = conditions.find((condition) => condition.field === "group")?.values[0]
    setGroup(typeof value === "string" && value ? value : ALL)
    if (conditions.length === 0) setSearch("")
  }, [])

  const hasFilter = search.trim().length > 0 || group !== ALL

  return (
    <>
      {/* 导出图片用的图版：挂在视口外，不占页面空间、不进无障碍树。
          常驻渲染是为了点按钮时立刻能截，不必临时挂载再等布局。 */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          left: -10000,
          top: 0,
          pointerEvents: "none",
          zIndex: -1,
        }}
      >
        <QuoteImage rows={rows} quoteDate={quoteDate} />
      </div>

      <DataGrid
      table={table}
      recordCount={filtered.length}
      emptyMessage="没有符合条件的行情。请清空筛选或换个关键词。"
      tableLayout={{ headerSticky: true, dense: false }}
    >
      <Frame dense variant="default" spacing="default" className="@container/grid w-full">
        <FrameHeader className="flex-row flex-wrap items-center justify-between gap-x-3 gap-y-2 max-sm:flex-nowrap max-sm:gap-2">
          <div className="flex min-w-0 items-center gap-2.5 max-sm:gap-1.5">
            <IconTile size="sm" aria-hidden="true" className="max-sm:hidden">
              <FileText />
            </IconTile>
            <div className="flex min-w-0 flex-col gap-px max-sm:flex-row max-sm:items-baseline max-sm:gap-1.5">
              <FrameTitle>物料行情日报</FrameTitle>
              <FrameDescription className="flex flex-wrap items-center gap-x-1.5 text-xs max-sm:flex-nowrap">
                <span className="tabular-nums whitespace-nowrap">
                  {quoteDate || "尚未同步"}
                </span>
                <span
                  aria-hidden="true"
                  className="text-muted-foreground/50 max-sm:hidden"
                >
                  <span aria-hidden="true" className="mx-1.5 inline-block size-1 shrink-0 rounded-full bg-muted-foreground/40" />
                </span>
                <span className="tabular-nums max-sm:hidden">
                  {filtered.length} 个品种
                </span>
                <span aria-hidden="true" className="text-muted-foreground/50 max-sm:hidden">
                  <span aria-hidden="true" className="mx-1.5 inline-block size-1 shrink-0 rounded-full bg-muted-foreground/40" />
                </span>
                <span className="max-sm:hidden">
                  红涨绿跌，现货记涨跌额、期货记涨跌幅
                </span>
              </FrameDescription>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 max-sm:min-w-0 max-sm:flex-1 max-sm:flex-nowrap max-sm:justify-end max-sm:gap-1.5">
            <InputGroup className="min-w-0 flex-1 sm:w-[220px] sm:flex-none max-sm:hidden">
              <InputGroupAddon align="inline-start">
                <IconPlaceholder
                  lucide="SearchIcon"
                  tabler="IconSearch"
                  hugeicons="Search01Icon"
                  phosphor="MagnifyingGlassIcon"
                  remixicon="RiSearchLine"
                  className="text-muted-foreground size-4"
                  aria-hidden="true"
                />
              </InputGroupAddon>
              <InputGroupInput
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="搜索品名..."
                aria-label="搜索品名"
              />
              {search ? (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    aria-label="清除搜索"
                    size="icon-xs"
                    onClick={() => setSearch("")}
                  >
                    <XIcon aria-hidden="true" />
                  </InputGroupButton>
                </InputGroupAddon>
              ) : null}
            </InputGroup>

            <Filters
              fields={filterFields}
              query={filterQuery}
              onQueryChange={handleFilterChange}
              variant="basic"
              size="sm"
              labels={{
                addFilter: "添加筛选",
                clearAll: "清除",
                builderEmpty: "还没有筛选条件",
                builderEmptyHint: "按板块缩小行情范围",
                showRecords: "按以下条件筛选",
              }}
              operatorLabels={{ is: "等于", is_not: "不等于" }}
              trigger={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="添加筛选"
                  className="max-sm:size-7 max-sm:p-0"
                >
                  <ListFilterPlus aria-hidden="true" />
                  <span className="max-sm:sr-only">添加筛选</span>
                </Button>
              }
            />

            {hasFilter ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-muted-foreground max-sm:hidden"
                onClick={() => {
                  setSearch("")
                  setGroup(ALL)
                }}
              >
                清空筛选
              </Button>
            ) : null}

            {/* 导出的图是「完整日报」，不跟随上面的板块筛选 ——
                给领导的是全景，缺了板块会被当成数据不全。 */}
            <Button
              type="button"
              size="sm"
              aria-label="导出图片"
              disabled={exporting || rows.length === 0}
              className="max-sm:size-7 max-sm:p-0"
              onClick={async () => {
                setExporting(true)
                try {
                  await exportImage(quoteDate)
                  toast.success("图片已生成，可直接转发")
                } catch (error) {
                  toast.error(
                    error instanceof Error ? error.message : "导出图片失败"
                  )
                } finally {
                  setExporting(false)
                }
              }}
            >
              <DownloadIcon aria-hidden="true" />
              <span className="max-sm:sr-only">
                {exporting ? "生成中…" : "导出图片"}
              </span>
            </Button>
          </div>
        </FrameHeader>

        <FramePanel className="p-0">
          {/* 手机端板块信息已由分卡标题承载，顶部四板块卡隐藏避免重复；筛选走工具条。 */}
          {!isMobile ? (
            <GroupCards groups={groups} rows={rows} active={group} onChange={setGroup} />
          ) : null}
          {isMobile ? (
            <MobileQuoteList
              rows={table.getRowModel().rows.map((row) => row.original)}
            />
          ) : (
            <DataGridScrollArea>
              <DataGridTable
                footerContent={
                  filtered.length > 0 ? (
                    <TotalsRow table={table} rows={filtered} />
                  ) : undefined
                }
              />
            </DataGridScrollArea>
          )}
          <Separator />
          <FrameFooter>
            <DataGridPagination
              sizes={PAGE_SIZES}
              rowsPerPageLabel="每页"
              info="{from}–{to} / 共 {count} 条"
              previousPageLabel="上一页"
              nextPageLabel="下一页"
            />
          </FrameFooter>
        </FramePanel>
      </Frame>
      </DataGrid>
    </>
  )
}
