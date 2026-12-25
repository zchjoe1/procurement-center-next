import type { Metadata } from "next"
import { notFound } from "next/navigation"
import {
  Boxes,
  FileText,
  ShieldCheck,
  TrendingUp,
  TriangleAlert,
  Users,
} from "lucide-react"

import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { getMaterialEntity } from "@/lib/entity-material"
import { PriceTrendChart, StockTrendChart } from "./charts"

export const metadata: Metadata = { title: "材料聚合" }

const STATUS: Record<string, { label: string; variant: "success-light" | "warning-light" | "destructive-light" | "info-light" | "secondary" }> = {
  ok: { label: "正常", variant: "success-light" },
  warn: { label: "预警", variant: "warning-light" },
  low: { label: "库存偏低", variant: "destructive-light" },
  out: { label: "缺货", variant: "destructive-light" },
  watch: { label: "关注", variant: "info-light" },
  na: { label: "无安全库存", variant: "secondary" },
}

const num = (v: number) =>
  v.toLocaleString("zh-CN", { maximumFractionDigits: 1 })

const amount = (v: number) => (v > 0 ? `${num(v)} 吨` : "—")

/** 单边框：去掉 Frame 外壳的边框、底色与留白，只保留 FramePanel 的一道边线。 */
const SINGLE_FRAME = {
  variant: "ghost" as const,
  className: "gap-0 bg-transparent p-0",
}

const gradeClass = (g: string) =>
  g === "A"
    ? "bg-[color-mix(in_oklch,var(--category-a)_12%,transparent)] text-[var(--category-a)]"
    : g === "B"
      ? "bg-[color-mix(in_oklch,var(--category-b)_12%,transparent)] text-[var(--category-b)]"
      : g === "C"
        ? "bg-[color-mix(in_oklch,var(--category-c)_12%,transparent)] text-[var(--category-c)]"
        : "bg-muted text-muted-foreground"

export default async function MaterialEntityPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const entity = await getMaterialEntity(id).catch(() => null)
  if (!entity) notFound()

  const status = STATUS[entity.status] ?? STATUS.na
  const coverage =
    entity.safetyTon > 0
      ? Math.min(100, Math.round((entity.qtyTon / entity.safetyTon) * 100))
      : null

  const kpis = [
    {
      label: "现存量",
      value: amount(entity.qtyTon),
      note: "常规口径 · 不含留货",
      icon: <Boxes />,
      tone: "text-muted-foreground",
      surface: "bg-muted/60 dark:bg-muted/40",
    },
    {
      label: "安全库存",
      value: amount(entity.safetyTon),
      note: "按物料参考值",
      icon: <ShieldCheck />,
      tone: "text-muted-foreground",
      surface: "bg-muted/60 dark:bg-muted/40",
    },
    {
      label: "采购缺口",
      value: amount(entity.gapTon),
      note:
        entity.gapTon > 0
          ? "需补货"
          : entity.avgPrice12m !== null
            ? `库存充足 · 近 12 月均价 ¥${num(entity.avgPrice12m)}`
            : "库存充足",
      icon: <TriangleAlert />,
      tone: entity.gapTon > 0 ? "text-destructive" : "text-success",
      surface:
        entity.gapTon > 0
          ? "bg-destructive/10 dark:bg-destructive/15"
          : "bg-success/10 dark:bg-success/15",
    },
    {
      label: "关联供应商",
      value: entity.suppliers.length > 0 ? `${entity.suppliers.length} 家` : "—",
      note: "按供货物资文本匹配估算",
      icon: <Users />,
      tone: "text-muted-foreground",
      surface: "bg-muted/60 dark:bg-muted/40",
    },
  ]

  return (
    <div className="w-full bg-muted/35 px-4 py-5 md:px-7 md:py-6">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-4">
        {/* 抬头：暖灰底 + 实体身份徽章 */}
        <Frame {...SINGLE_FRAME}>
          <FramePanel className="px-5 py-4">
            <nav aria-label="面包屑" className="text-xs text-muted-foreground">
              库存 / 材料聚合 / <span className="text-foreground">{entity.name}</span>
            </nav>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <IconTile variant="soft" size="sm" className="text-info">
                <Boxes />
              </IconTile>
              <h1 className="text-xl font-semibold tracking-tight">{entity.name}</h1>
              <Badge variant={status.variant}>{status.label}</Badge>
              {entity.category && (
                <Badge variant="outline">{entity.category}</Badge>
              )}
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                库存更新 {entity.updatedAt.slice(0, 16).replace("T", " ")}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs tabular-nums text-muted-foreground">
              <span>编码 {entity.code}</span>
              {entity.spec && <span>规格 {entity.spec}</span>}
              <span>经济批量 {amount(entity.batchTon)}</span>
              <span>
                本月出库 {amount(entity.outQtyTon)} / 上月 {amount(entity.outPrevMonthTon)}
              </span>
            </div>
          </FramePanel>
        </Frame>

        {/* 四联 KPI：每项一个语义浅底，亮暗两套都不发闷 */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((kpi) => (
            <Frame key={kpi.label} {...SINGLE_FRAME}>
              <FramePanel className={`px-4 py-4 ${kpi.surface}`}>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    {kpi.label}
                  </span>
                  <IconTile variant="soft" size="xs" className={kpi.tone}>
                    {kpi.icon}
                  </IconTile>
                </div>
                <div className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">
                  {kpi.value}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">{kpi.note}</div>
              </FramePanel>
            </Frame>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* 库存明细 + 覆盖率 */}
          <Frame {...SINGLE_FRAME}>
            <FramePanel className="p-0">
              <FrameHeader className="flex-row items-center justify-between border-b border-border px-4 py-3">
                <div className="flex items-center gap-2">
                  <IconTile variant="soft" size="xs" className="text-info">
                    <Boxes />
                  </IconTile>
                  <FrameTitle>库存明细</FrameTitle>
                </div>
                {coverage !== null && (
                  <Badge
                    variant={
                      coverage >= 100
                        ? "success-light"
                        : coverage >= 60
                          ? "warning-light"
                          : "destructive-light"
                    }
                  >
                    安全库存覆盖 {coverage}%
                  </Badge>
                )}
              </FrameHeader>
              {entity.stockSeries.length > 0 && (
                <div className="border-b border-border px-3 pb-2 pt-3">
                  <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                    <span>近 {entity.stockSeries.length} 天库存走势</span>
                    <span>虚线：安全库存 {amount(entity.safetyTon)}</span>
                  </div>
                  <StockTrendChart
                    data={entity.stockSeries}
                    safetyTon={entity.safetyTon}
                  />
                </div>
              )}
              <div className="divide-y divide-border">
                {entity.stockRows.map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">{row.name}</span>
                        <Badge variant={(STATUS[row.status] ?? STATUS.na).variant}>
                          {(STATUS[row.status] ?? STATUS.na).label}
                        </Badge>
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {row.code} · {row.category || "—"} · 安全 {amount(row.safetyTon)}
                      </div>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <div className="font-semibold">{amount(row.qtyTon)}</div>
                      <div className="text-xs text-muted-foreground">
                        缺口 {amount(row.gapTon)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </FramePanel>
          </Frame>

          {/* 材料标准 */}
          <Frame {...SINGLE_FRAME}>
            <FramePanel className="p-0">
              <FrameHeader className="flex-row items-center justify-between border-b border-border px-4 py-3">
                <div className="flex items-center gap-2">
                  <IconTile variant="soft" size="xs" className="text-warning">
                    <FileText />
                  </IconTile>
                  <FrameTitle>材料标准</FrameTitle>
                </div>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {entity.standards.length} 条
                </span>
              </FrameHeader>
              <div className="divide-y divide-border">
                {entity.standards.length ? (
                  entity.standards.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-medium">{s.standardNo}</span>
                          <Badge
                            variant={s.status === "active" ? "success-light" : "secondary"}
                          >
                            {s.status === "active" ? "现行" : "已废止"}
                          </Badge>
                        </div>
                        <div className="mt-0.5 truncate text-xs text-muted-foreground">
                          {s.materialName}
                          {s.grade ? ` · ${s.grade}` : ""}
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                    暂无匹配标准
                  </div>
                )}
              </div>
            </FramePanel>
          </Frame>

          {/* 采购价格：NC 采购发票加权含税价 + 月度走势 */}
          <Frame {...SINGLE_FRAME}>
            <FramePanel className="p-0">
              <FrameHeader className="flex-row items-center justify-between border-b border-border px-4 py-3">
                <div className="flex items-center gap-2">
                  <IconTile variant="soft" size="xs" className="text-info">
                    <TrendingUp />
                  </IconTile>
                  <FrameTitle>采购价格</FrameTitle>
                </div>
                <span className="text-xs tabular-nums text-muted-foreground">
                  近 12 个月 · {entity.purchaseRows} 笔
                </span>
              </FrameHeader>
              {entity.priceSeries.length > 0 && (
                <div className="border-b border-border px-3 pb-2 pt-3">
                  <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                    <span>月度加权含税单价</span>
                    <span>
                      元/吨
                      {entity.avgPrice12m !== null &&
                        ` · 虚线均价 ¥${num(entity.avgPrice12m)}`}
                    </span>
                  </div>
                  <PriceTrendChart
                    data={entity.priceSeries}
                    avgPrice={entity.avgPrice12m}
                  />
                </div>
              )}
              <div className="divide-y divide-border">
                {entity.latestPurchase && (
                  <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">最近采购</span>
                        <Badge variant="info-light">含税</Badge>
                      </div>
                      <div className="mt-0.5 truncate text-xs text-muted-foreground">
                        {entity.latestPurchase.date} · {entity.latestPurchase.supplier}
                        {entity.latestPurchase.spec ? ` · ${entity.latestPurchase.spec}` : ""}
                      </div>
                    </div>
                    <div className="shrink-0 tabular-nums font-semibold">
                      ¥{num(entity.latestPurchase.price)} 元/吨
                    </div>
                  </div>
                )}
                {entity.priceBySupplier.map((s) => (
                  <div
                    key={s.supplier}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">{s.supplier}</div>
                      <div className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                        近 30 天 {s.rows} 笔 · {num(s.qty)} 吨
                      </div>
                    </div>
                    <div className="shrink-0 tabular-nums font-semibold">
                      ¥{num(s.price)} 元/吨
                    </div>
                  </div>
                ))}
                {!entity.priceSeries.length && (
                  <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                    暂无可确认单位的采购发票记录
                  </div>
                )}
              </div>
              <div className="border-t border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
                按物料名精确匹配 NC 采购发票；加权含税单价 = 金额合计 ÷ 数量合计
              </div>
            </FramePanel>
          </Frame>

          {/* 关联供应商：文本匹配估算口径 */}
          <Frame {...SINGLE_FRAME}>
            <FramePanel className="p-0">
              <FrameHeader className="flex-row items-center justify-between border-b border-border px-4 py-3">
                <div className="flex items-center gap-2">
                  <IconTile variant="soft" size="xs" className="text-info">
                    <Users />
                  </IconTile>
                  <FrameTitle>关联供应商</FrameTitle>
                </div>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {entity.suppliers.length} 家 · 文本匹配估算
                </span>
              </FrameHeader>
              <div className="divide-y divide-border">
                {entity.suppliers.length ? (
                  entity.suppliers.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-medium">{s.name}</span>
                          {s.category && (
                            <span
                              className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center px-1.25 text-xs font-medium ${gradeClass(s.category)}`}
                            >
                              {s.category}级
                            </span>
                          )}
                          {s.status && <Badge variant="outline">{s.status}</Badge>}
                        </div>
                        <div className="mt-0.5 truncate text-xs text-muted-foreground">
                          {s.materials}
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                    暂无文本匹配的供应商
                  </div>
                )}
              </div>
            </FramePanel>
          </Frame>
        </div>
      </div>
    </div>
  )
}
