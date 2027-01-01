"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import {
  Building2,
  ChevronRight,
  ListOrdered,
  Map as MapIcon,
  MapPin,
  TrendingUp,
  TriangleAlert,
} from "lucide-react"

import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { Button } from "@/components/ui/button"
import {
  DataGrid,
  dataGridFeatures,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import { useTable, type ColumnDef } from "@tanstack/react-table"
import { cn } from "cn"
import { GradeBadge } from "@/features/suppliers/grade-badge"
import { KpiCard } from "@/features/suppliers/kpi-card"
import type {
  ProvinceAgg,
  SupplierGeoData,
  SupplierGeoRow,
} from "@/lib/supplier-geo"

/**
 * 供应商地理分布（省级 choropleth）。
 *
 * 2026-12-20 按供应商/资质页新基线重做：
 * - 4 张 KPI 卡（已定位 / 覆盖省份 / 前三省集中度 / 无地址未上色）；
 * - 告警收成一行细条，去掉两个 disabled 占位按钮与假「去补录」徽章；
 * - 海域改中性灰、0 家省份走最浅暖灰，海陆分色；
 * - 悬停自绘浮层（省名 · 家数 · 城市 / 分级），点击省份或排行行下钻；
 * - 选中省卡与地图卡等高，列表可滚动，去掉每行重复的「定点」徽章。
 *
 * 配色只认 globals.css 的 --heat-1…5（亮暗两套随主题切），不在 JS 拼色值。
 */

export interface ChinaPaths {
  width: number
  height: number
  provinces: { name: string; d: string }[]
}

/** 5 档离散热力：0 / 1–2 / 3–5 / 6–10 / 11+。 */
function tierOf(n: number): number {
  if (!n) return 0
  if (n <= 2) return 1
  if (n <= 5) return 2
  if (n <= 10) return 3
  return 4
}

const TIER_FILL = [
  "fill-[var(--heat-1)]",
  "fill-[var(--heat-2)]",
  "fill-[var(--heat-3)]",
  "fill-[var(--heat-4)]",
  "fill-[var(--heat-5)]",
]

const GEO_SUPPLIER_COLUMNS: ColumnDef<DataGridFeatures, SupplierGeoRow>[] = [
  {
    id: "name",
    accessorKey: "name",
    header: "供应商",
    cell: ({ row }) => (
      <div className="flex min-w-0 flex-col">
        <span
          className="block truncate text-[13px] font-medium"
          title={row.original.name}
        >
          {row.original.name}
        </span>
        <span
          className="text-muted-foreground block truncate text-xs"
          title={row.original.address || undefined}
        >
          {row.original.address || "—"}
        </span>
      </div>
    ),
    size: 220,
    enableSorting: false,
  },
  {
    id: "grade",
    accessorKey: "category",
    header: "分级",
    cell: ({ row }) => (
      <GradeBadge
        grade={row.original.category ? `${row.original.category}级` : "未分级"}
      />
    ),
    size: 64,
    enableSorting: false,
  },
] as const

const TIER_SWATCH = [
  "bg-[var(--heat-1)]",
  "bg-[var(--heat-2)]",
  "bg-[var(--heat-3)]",
  "bg-[var(--heat-4)]",
  "bg-[var(--heat-5)]",
] as const

/** 选中态：foreground 2.5px 描边 + 1px 底色分离环。inline style 覆盖基础 class 的 1.1px。 */
const SELECTED_RING = {
  stroke: "var(--foreground)",
  strokeWidth: 2.5,
  paintOrder: "stroke" as const,
  filter: "drop-shadow(0 0 1px var(--background))",
}

function pctOf(a: number, b: number) {
  return b ? `${((a / b) * 100).toFixed(1)}%` : "—"
}

const KPI_CARD_CLASS = "w-72 shrink-0 snap-start @2xl:w-full"

function Unit({ children }: { children: string }) {
  return <span className="ml-0.5 align-baseline text-sm font-medium">{children}</span>
}

type HoverTip = { name: string; left: number; top: number }

export function SupplierGeoView({ data }: { data: SupplierGeoData }) {
  const [selected, setSelected] = useState<string | null>(
    data.provinces[0]?.name ?? null
  )
  const [hover, setHover] = useState<HoverTip | null>(null)
  const mapRef = useRef<HTMLDivElement>(null)
  // 省界路径 292KB：不再随 RSC payload 每请求下发，改为客户端独立 chunk 懒加载
  // （性能审计 P1-3）。加载完后渲染与原版一致的 SVG，期间占位保持同尺寸。
  const [geo, setGeo] = useState<ChinaPaths | null>(null)

  useEffect(() => {
    let alive = true
    void import("@/lib/china-provinces.json")
      .then((mod) => {
        if (alive) setGeo(mod.default as ChinaPaths)
      })
      .catch(() => {
        // 静态 chunk 加载失败（网络异常）：保持占位，刷新页面重试。
      })
    return () => {
      alive = false
    }
  }, [])

  const byName = useMemo(
    () => new Map(data.provinces.map((province) => [province.name, province])),
    [data.provinces]
  )
  const current = selected ? (byName.get(selected) ?? null) : null
  const geoRows = current?.suppliers ?? []
  const table = useTable({
    features: dataGridFeatures,
    data: geoRows,
    columns: GEO_SUPPLIER_COLUMNS,
    getRowId: (row) => String(row.id),
  })
  const tipAgg = hover ? (byName.get(hover.name) ?? null) : null
  const top6Sum = data.top.reduce((sum, province) => sum + province.n, 0)
  const top3 = data.provinces.slice(0, 3)
  const top3Sum = top3.reduce((sum, province) => sum + province.n, 0)
  const maxTop = data.top[0]?.n ?? 1
  const nonDesignated = data.total - data.designated

  function showHover(name: string, clientX: number, clientY: number) {
    const box = mapRef.current
    if (!box) return
    const rect = box.getBoundingClientRect()
    setHover({
      name,
      left: Math.max(8, Math.min(clientX - rect.left + 12, rect.width - 176)),
      top: Math.max(8, Math.min(clientY - rect.top + 12, rect.height - 72)),
    })
  }

  function clearHover(name: string) {
    setHover((tip) => (tip?.name === name ? null : tip))
  }

  return (
    <div className="@container flex min-w-0 flex-col gap-3">
      <h1 className="sr-only">供应商地理分布</h1>

      <div className="no-scrollbar flex snap-x snap-mandatory scroll-smooth items-stretch gap-4 overflow-x-auto @2xl:grid @2xl:grid-cols-4 @2xl:snap-none @2xl:overflow-visible">
        <KpiCard
          className={KPI_CARD_CLASS}
          label="已定位供应商"
          icon={<MapPin />}
          tone="info"
          value={
            <>
              {data.located}
              <Unit>家</Unit>
            </>
          }
        >
          {`占全部 ${data.total} 家的 ${pctOf(data.located, data.total)}`}
        </KpiCard>
        <KpiCard
          className={KPI_CARD_CLASS}
          label="覆盖省级行政区"
          icon={<MapIcon />}
          tone="success"
          value={
            <>
              {data.provinceCount}
              <Unit>个</Unit>
            </>
          }
        >
          {`前 6 省合计 ${top6Sum} 家，占已定位 ${pctOf(top6Sum, data.located)}`}
        </KpiCard>
        <KpiCard
          className={KPI_CARD_CLASS}
          label="前三省集中度"
          icon={<TrendingUp />}
          tone="muted"
          value={
            <>
              {top3Sum > 0 ? ((top3Sum / data.located) * 100).toFixed(1) : "—"}
              <Unit>%</Unit>
            </>
          }
        >
          {top3.length > 0
            ? `${top3.map((province) => `${province.name} ${province.n}`).join(" · ")}，共 ${top3Sum} 家`
            : "暂无可定位供应商"}
        </KpiCard>
        <KpiCard
          className={KPI_CARD_CLASS}
          label="无地址未上色"
          icon={<TriangleAlert />}
          tone="warning"
          value={
            <>
              {data.empty}
              <Unit>家</Unit>
            </>
          }
        >
          {data.empty > 0 && data.empty === nonDesignated
            ? `${nonDesignated} 家非定点均未录地址`
            : "源数据未录地址 · 不计入地图"}
        </KpiCard>
      </div>

      {/* 诚实提示：缺地址是源数据未录，分母是已定位家数 */}
      <div
        role="status"
        className="border-warning/30 bg-warning/5 text-warning-foreground dark:text-warning flex min-h-10 flex-wrap items-center gap-x-2 gap-y-1.5 border px-3 py-2 text-xs"
      >
        <TriangleAlert
          className="text-warning size-3.5 shrink-0"
          aria-hidden="true"
        />
        <span>
          <b className="font-semibold">
            {data.empty.toLocaleString("zh-CN")} 家非定点供应商没有地址
          </b>
          ，图上只统计 {data.located} 家可定位供应商（{data.located}/
          {data.total}）；有地址但判不出省份 {data.unknown} 家，不猜。
        </span>
        <Link
          href="/ledger/suppliers"
          className="focus-visible:ring-ring ml-auto inline-flex shrink-0 items-center gap-0.5 font-semibold underline underline-offset-2 focus-visible:ring-2 focus-visible:outline-none"
        >
          去供应商档案补录
          <ChevronRight className="size-3" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:h-[586px] lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_336px] lg:grid-rows-[minmax(0,1fr)]">
        {/* 地图：唯一自绘的图形（ReUI 没有中国 choropleth） */}
        <Frame dense variant="default" spacing="default" className="flex min-h-0 flex-col">
          <FrameHeader>
            <div className="flex items-center gap-2.5">
              <IconTile size="sm">
                <MapPin />
              </IconTile>
              <div className="min-w-0">
                <FrameTitle>省级分布</FrameTitle>
                <FrameDescription className="text-xs">
                  {data.located} 家定点供应商
                </FrameDescription>
              </div>
            </div>
          </FrameHeader>
          <FramePanel className="flex min-h-0 flex-1 flex-col p-0">
            <div ref={mapRef} className="relative min-h-0 flex-1 px-3.5 pt-1">
              <div className="mx-auto aspect-[780/573.5] w-full lg:h-full">
                {geo ? (
                <svg
                  className="block h-full w-full"
                  viewBox={`0 0 ${geo.width} ${geo.height}`}
                  role="img"
                  aria-label="中国省级供应商分布"
                >
                  {geo.provinces.map((province) => {
                    if (!province.name) {
                      return (
                        <path
                          key="__sea"
                          className="fill-muted-foreground/25 stroke-white [stroke-width:1.1] dark:stroke-[#0a0a0a]"
                          d={province.d}
                          aria-hidden
                        />
                      )
                    }
                    const n = byName.get(province.name)?.n ?? 0
                    const isOn = province.name === selected
                    return (
                      <path
                        key={province.name}
                        className={[
                          "cursor-pointer transition-opacity [stroke-width:1.1] hover:opacity-85 focus-visible:opacity-85 focus-visible:outline-none",
                          TIER_FILL[tierOf(n)],
                          "stroke-white dark:stroke-[#0a0a0a]",
                        ].join(" ")}
                        style={isOn ? SELECTED_RING : undefined}
                        d={province.d}
                        role="button"
                        tabIndex={0}
                        aria-label={`${province.name}，${n} 家`}
                        aria-pressed={isOn}
                        onClick={() => setSelected(province.name)}
                        onMouseMove={(event) =>
                          showHover(
                            province.name,
                            event.clientX,
                            event.clientY
                          )
                        }
                        onMouseLeave={() => clearHover(province.name)}
                        onFocus={(event) => {
                          const rect =
                            event.currentTarget.getBoundingClientRect()
                          showHover(
                            province.name,
                            rect.left + rect.width / 2,
                            rect.top + rect.height / 2
                          )
                        }}
                        onBlur={() => clearHover(province.name)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault()
                            setSelected(province.name)
                          }
                        }}
                      />
                    )
                  })}
                </svg>
                ) : (
                  <div
                    className="text-muted-foreground flex h-full w-full items-center justify-center text-xs"
                    aria-label="地图加载中"
                  >
                    正在加载地图…
                  </div>
                )}
              </div>
              {hover && geo ? (
                <div
                  className="bg-foreground text-background pointer-events-none absolute z-10 w-max max-w-44 px-2.5 py-1.5 text-[11px] leading-4 shadow-sm"
                  style={{ left: hover.left, top: hover.top }}
                >
                  <div className="font-semibold">
                    {hover.name} · {tipAgg?.n ?? 0} 家
                  </div>
                  {tipAgg ? (
                    <>
                      <div className="text-background/70">
                        定点 {tipAgg.designated} 家 · {tipAgg.cities} 个城市
                      </div>
                      <div className="text-background/70 tabular-nums">
                        A {tipAgg.a} · B {tipAgg.b} · C {tipAgg.c} · 未分级{" "}
                        {tipAgg.na}
                      </div>
                    </>
                  ) : (
                    <div className="text-background/70">暂无已定位供应商</div>
                  )}
                </div>
              ) : null}
            </div>
            <div className="text-muted-foreground flex flex-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <i className="bg-muted-foreground/25 inline-block h-2.5 w-3.5" />
                海域
              </span>
              {["0 家", "1–2", "3–5", "6–10", "11+"].map((label, index) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-1 whitespace-nowrap"
                >
                  {/* 0 家是最浅档，亮色卡上没边界，加 1px 内描边 */}
                  <i
                    className={`inline-block h-2.5 w-3.5 ${TIER_SWATCH[index]}`}
                    style={
                      index === 0
                        ? { boxShadow: "inset 0 0 0 1px var(--border)" }
                        : undefined
                    }
                  />
                  {label}
                </span>
              ))}
              <span className="text-muted-foreground/70">
                色块越深，供应商家数越多 · 黑框为当前选中省份
              </span>
            </div>
          </FramePanel>
        </Frame>

        {/* 右侧：排名 + 下钻 */}
        <div className="flex min-h-0 flex-col gap-3">
          <Frame dense variant="default" spacing="default" className="flex-none">
            <FrameHeader>
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <IconTile size="sm" aria-hidden="true">
                    <ListOrdered />
                  </IconTile>
                  <div className="flex min-w-0 flex-col">
                    <FrameTitle>数量前 6</FrameTitle>
                  </div>
                </div>
                <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                  占已定位 {pctOf(top6Sum, data.located)}
                </span>
              </div>
            </FrameHeader>
            <FramePanel className="p-1">
              {data.top.map((province, index) => {
                const on = province.name === selected
                return (
                  <Button
                    key={province.name}
                    variant="ghost"
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSelected(province.name)}
                    className={cn(
                      "focus-visible:ring-ring flex h-8 w-full shrink items-center justify-start gap-2 rounded-none border-0 bg-transparent px-2 text-left font-normal whitespace-normal transition-colors focus-visible:ring-2 focus-visible:outline-none active:not-aria-[haspopup]:translate-y-0",
                      on
                        ? "bg-muted/70 font-semibold hover:bg-muted/70"
                        : "hover:bg-muted/40"
                    )}
                  >
                    <span className="text-muted-foreground w-4 shrink-0 text-[11px] tabular-nums">
                      {index + 1}
                    </span>
                    <span className="w-9 shrink-0 text-[13px]">
                      {province.name}
                    </span>
                    <span className="bg-muted block h-1 min-w-0 flex-1 overflow-hidden">
                      <span
                        className={cn(
                          "block h-full",
                          on ? "bg-foreground" : "bg-muted-foreground/60"
                        )}
                        style={{
                          width: `${Math.max(2, (province.n / maxTop) * 100)}%`,
                        }}
                      />
                    </span>
                    <span className="w-5 shrink-0 text-right text-[13px] tabular-nums">
                      {province.n}
                    </span>
                    <span className="text-muted-foreground w-10 shrink-0 text-right text-[11px] tabular-nums">
                      {pctOf(province.n, data.located)}
                    </span>
                  </Button>
                )
              })}
            </FramePanel>
          </Frame>

          <Frame dense variant="default" spacing="default" className="flex min-h-0 flex-1 flex-col">
            {current ? (
              <>
                <FrameHeader className="flex-row items-center gap-2.5">
                  <IconTile size="sm" aria-hidden="true">
                    <Building2 />
                  </IconTile>
                  <div className="min-w-0">
                    <FrameTitle>{current.name}</FrameTitle>
                    <FrameDescription className="text-xs tabular-nums">
                      已定位 {current.n} 家 · {current.cities} 个城市 ·{" "}
                      {current.designated === current.n
                        ? "全部定点"
                        : `定点 ${current.designated} 家`}
                    </FrameDescription>
                  </div>
                </FrameHeader>
                <div className="border-border flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-3.5 py-2 text-xs">
                  {[
                    { label: "A 级", value: current.a, dot: "bg-success" },
                    { label: "B 级", value: current.b, dot: "bg-info" },
                    { label: "C 级", value: current.c, dot: "bg-warning" },
                    {
                      label: "未分级",
                      value: current.na,
                      dot: "bg-muted-foreground/50",
                    },
                  ].map((item) => (
                    <span
                      key={item.label}
                      className="inline-flex items-center gap-1.5"
                    >
                      <i
                        className={cn("size-1.5 shrink-0", item.dot)}
                        aria-hidden="true"
                      />
                      {item.label}
                      <b className="font-medium tabular-nums">{item.value}</b>
                    </span>
                  ))}
                </div>
                <FramePanel className="max-h-[320px] min-h-0 overflow-y-auto p-0 lg:max-h-none lg:flex-1">
                  <DataGrid
                    table={table}
                    recordCount={geoRows.length}
                    tableLayout={{ dense: true }}
                    tableClassNames={{
                      edgeCell:
                        "first:ps-(--frame-panel-header-px) last:pe-(--frame-panel-header-px)",
                    }}
                  >
                    <DataGridTable />
                  </DataGrid>
                </FramePanel>
                <FrameFooter className="text-muted-foreground flex-none text-xs">
                  共 {current.n} 家 · 按 A → B → C → 未分级排序
                  {current.n > 5 ? " · 列表可滚动查看全部" : ""}
                </FrameFooter>
              </>
            ) : (
              <FramePanel className="text-muted-foreground px-3.5 py-10 text-center text-xs">
                点地图或排行里的省份查看明细
              </FramePanel>
            )}
          </Frame>
        </div>
      </div>
    </div>
  )
}

export type { ProvinceAgg }
