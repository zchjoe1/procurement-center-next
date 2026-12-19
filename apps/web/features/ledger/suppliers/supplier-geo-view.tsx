"use client"

import { MapPin } from "lucide-react"
import { useMemo, useState } from "react"

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/reui/alert"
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
import { Button } from "@/components/ui/button"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item"
import type { ProvinceAgg, SupplierGeoData } from "@/lib/supplier-geo"

export interface ChinaPaths {
  width: number
  height: number
  provinces: { name: string; d: string }[]
}

/** 5 档离散热力：0 / 1–2 / 3–5 / 6–10 / 11+。色值在 globals.css 的 --heat-1…5，
 *  亮暗两套随主题自动切；这里只给档位，不在 JS 里拼颜色。 */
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
] as const

const TIER_SWATCH = [
  "bg-[var(--heat-1)]",
  "bg-[var(--heat-2)]",
  "bg-[var(--heat-3)]",
  "bg-[var(--heat-4)]",
  "bg-[var(--heat-5)]",
] as const

/** 选中态不能再蓝描边（蓝与紫同属冷色，紫块上不跳），改中性双环：
 *  foreground 2.5px 描边 + 1px 底色分离环。inline style 覆盖基础 class 的 1.1px。 */
const SELECTED_RING = {
  stroke: "var(--foreground)",
  strokeWidth: 2.5,
  paintOrder: "stroke" as const,
  filter: "drop-shadow(0 0 1px var(--background))",
}

function pctOf(a: number, b: number) {
  return b ? `${((a / b) * 100).toFixed(1)}%` : "—"
}

/** 分级用 ReUI Badge 的 -light / outline 变体，不自造色块。 */
function CategoryBadge({ category }: { category: string }) {
  if (category === "A") return <Badge variant="success-light">A 级</Badge>
  if (category === "B") return <Badge variant="info-light">B 级</Badge>
  if (category === "C") return <Badge variant="warning-light">C 级</Badge>
  return <Badge variant="outline">未分级</Badge>
}

export function SupplierGeoView({ data, geo }: { data: SupplierGeoData; geo: ChinaPaths }) {
  const [selected, setSelected] = useState<string | null>(data.provinces[0]?.name ?? null)
  const byName = useMemo(
    () => new Map(data.provinces.map((province) => [province.name, province])),
    [data.provinces]
  )
  const current = selected ? (byName.get(selected) ?? null) : null
  const top6Sum = data.top.reduce((sum, province) => sum + province.n, 0)
  const top3Sum = data.top.slice(0, 3).reduce((sum, province) => sum + province.n, 0)

  return (
    <div className="flex flex-col gap-3">
      {/* 页头：页面级标题与操作，不是卡片 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="sr-only">供应商地理分布</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" size="sm" disabled title="字段说明待接入">
            字段说明
          </Button>
          <Button size="sm" disabled title="导出待接入">
            导出 CSV
          </Button>
        </div>
      </div>

      {/* 诚实提示：缺地址是源数据未录，分母是已定位家数 */}
      <Alert variant="warning">
        <AlertTitle className="line-clamp-none">
          {data.empty.toLocaleString("zh-CN")} 家非定点供应商没有地址（源数据未录，不是解析失败）
        </AlertTitle>
        <AlertDescription>
          图上只统计 {data.located} 家可定位供应商，比例为 {data.located}/{data.total}。
          {data.unknown > 0 ? `另有 ${data.unknown} 家有地址但判不出省份，未上色。` : null}
        </AlertDescription>
        <AlertAction>
          <Badge variant="outline">去补录 →</Badge>
        </AlertAction>
      </Alert>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {/* 地图：唯一自绘的图形（ReUI 没有中国 choropleth） */}
        <Frame className="self-start">
          <FrameHeader>
            <div className="flex items-center gap-2.5">
              <IconTile size="sm">
                <MapPin />
              </IconTile>
              <div className="min-w-0">
                <FrameTitle>省级分布</FrameTitle>
                <FrameDescription className="text-xs">
                  已定位 {data.located} 家 <span aria-hidden="true" className="mx-1.5 inline-block size-1 shrink-0 rounded-full bg-muted-foreground/40" /> 点 / 悬停查看
                </FrameDescription>
              </div>
            </div>
          </FrameHeader>
          <FramePanel className="px-3 py-2">
            <div className="flex justify-center">
              <svg
                className="block h-auto max-h-[42vh] w-auto max-w-full"
                viewBox={`0 0 ${geo.width} ${geo.height}`}
                role="img"
                aria-label="中国省级供应商分布"
              >
              {geo.provinces.map((province) => {
                if (!province.name) {
                  return (
                    <path
                      key="__sea"
                      className="fill-[var(--heat-1)] stroke-white [stroke-width:1.1] dark:stroke-[#0a0a0a]"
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
                      "cursor-pointer transition-opacity [stroke-width:1.1] hover:opacity-80 focus-visible:opacity-80 focus-visible:outline-none",
                      TIER_FILL[tierOf(n)],
                      "stroke-white dark:stroke-[#0a0a0a]",
                    ].join(" ")}
                    style={isOn ? SELECTED_RING : undefined}
                    d={province.d}
                    role="button"
                    tabIndex={0}
                    aria-label={`${province.name}，${n} 家`}
                    onClick={() => setSelected(province.name)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault()
                        setSelected(province.name)
                      }
                    }}
                  >
                    <title>{`${province.name} · ${n} 家`}</title>
                  </path>
                )
              })}
            </svg>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 px-1 text-xs text-muted-foreground">
              {["0 家", "1–2", "3–5", "6–10", "11+"].map((label, index) => (
                <span key={label} className="inline-flex items-center gap-1 whitespace-nowrap">
                  {/* 0 家是最浅档，亮色卡上没边界，按规格加 1px 内描边 */}
                  <i
                    className={`inline-block h-2.5 w-3.5 rounded-[2px] ${TIER_SWATCH[index]}`}
                    style={index === 0 ? { boxShadow: "inset 0 0 0 1px var(--border)" } : undefined}
                  />
                  {label}
                </span>
              ))}
              <span>色块越突出，定点供应商越多</span>
            </div>
          </FramePanel>
        </Frame>

        {/* 右侧：排名 + 下钻 */}
        <div className="flex flex-col gap-3">
          <Frame>
            <FrameHeader>
              <div className="flex items-baseline justify-between gap-2">
                <FrameTitle>数量前 6</FrameTitle>
                <span className="text-xs text-muted-foreground tabular-nums">
                  占已定位 {pctOf(top6Sum, data.located)}
                </span>
              </div>
            </FrameHeader>
            <FramePanel className="p-1">
              {data.top.map((province, index) => {
                const on = province.name === selected
                return (
                  <Item
                    key={province.name}
                    variant={on ? "muted" : "default"}
                    size="xs"
                    render={<button type="button" onClick={() => setSelected(province.name)} />}
                    className="w-full text-left"
                  >
                    <ItemContent>
                      <ItemTitle className="flex items-center gap-2 text-[13px] font-medium">
                        <span className="w-4 shrink-0 text-xs text-muted-foreground tabular-nums">
                          {index + 1}
                        </span>
                        {province.name}
                      </ItemTitle>
                    </ItemContent>
                    <ItemActions className="shrink-0 gap-2">
                      <span className="text-xs tabular-nums">{province.n}</span>
                      <Badge variant="outline" className="tabular-nums">
                        {pctOf(province.n, data.located)}
                      </Badge>
                    </ItemActions>
                  </Item>
                )
              })}
            </FramePanel>
            <FrameFooter className="text-xs text-muted-foreground">
              四川 + 江苏 + 辽宁 三地 {top3Sum} 家，占已定位 {pctOf(top3Sum, data.located)}
            </FrameFooter>
          </Frame>

          <Frame>
            <FrameHeader>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                <FrameTitle>{current ? current.name : "选择省份"}</FrameTitle>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {current
                    ? `${current.n} 家 · 定点 ${current.designated} 家 · ${current.cities} 个城市`
                    : "点地图或左侧排名"}
                </span>
              </div>
            </FrameHeader>
            {current ? (
              <>
                <FramePanel className="flex flex-wrap gap-1.5 px-3 py-2">
                  <CategoryBadge category="A" />
                  <span className="text-xs tabular-nums">A {current.a}</span>
                  <span className="mx-1 opacity-40">/</span>
                  <span className="text-xs tabular-nums">B {current.b}</span>
                  <span className="mx-1 opacity-40">/</span>
                  <span className="text-xs tabular-nums">C {current.c}</span>
                  <span className="mx-1 opacity-40">/</span>
                  <span className="text-xs tabular-nums">未分级 {current.na}</span>
                </FramePanel>
                <FramePanel className="p-1">
                  <div className="max-h-[200px] overflow-y-auto">
                    {current.suppliers.map((item) => (
                      <Item key={item.id} size="sm" variant="default">
                        <ItemContent className="min-w-0">
                          <ItemTitle className="truncate text-[13px]">{item.name}</ItemTitle>
                          <ItemDescription className="truncate text-xs">
                            {item.address || "—"}
                          </ItemDescription>
                        </ItemContent>
                        <ItemActions className="shrink-0 gap-1.5">
                          {item.designated === "定点" ? (
                            <Badge variant="success-outline">
                              定点
                            </Badge>
                          ) : null}
                          <CategoryBadge category={item.category} />
                        </ItemActions>
                      </Item>
                    ))}
                  </div>
                </FramePanel>
              </>
            ) : (
              <FramePanel className="px-3 py-6 text-center text-xs text-muted-foreground">
                还没有选中的省份
              </FramePanel>
            )}
          </Frame>
        </div>
      </div>

      {/* 页脚：解析口径 */}
      <InsetNote>
        省份由地址文本解析：{data.byHow.explicit} 条含省名、{data.byHow.city} 条按地名判省；判不出的不猜（
        {data.byHow.unknown} 条），地址为空的 {data.empty} 条不计入地图。
      </InsetNote>
    </div>
  )
}

function InsetNote({ children }: { children: React.ReactNode }) {
  return <p className="px-1 text-xs leading-relaxed text-muted-foreground">{children}</p>
}

export type { ProvinceAgg }
