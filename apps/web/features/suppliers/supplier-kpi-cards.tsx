import type { ReactNode } from "react"
import { Building2, Layers, ShieldCheck, TriangleAlert } from "lucide-react"

import { Frame, FramePanel } from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { Progress } from "@/components/ui/progress"
import { cn } from "cn"

import { KPI_TONE } from "./supplier-kpi-tone"
import type { SupplierCoverage, SupplierStats } from "@/lib/supplier-data"

/**
 * 供应商页顶部四张 KPI 卡。
 *
 * 卡片外壳用 ReUI `Frame` + `FramePanel`，标签行用 ReUI `IconTile`，
 * 语义色与抽屉三卡共用 `KPI_TONE`（总数中性 / 已分级 info / 资质覆盖 success /
 * 资料待完善 warning）。数字全部来自 getSupplierInitial() / getSupplierCoverage()，
 * 不写死。
 */

const GRADE_META = [
  { grade: "A级" as const, short: "A", color: "var(--category-a)" },
  { grade: "B级" as const, short: "B", color: "var(--category-b)" },
  { grade: "C级" as const, short: "C", color: "var(--category-c)" },
]

function Footnote({ children }: { children: ReactNode }) {
  return (
    <div className="mt-auto flex min-w-0 flex-col gap-2 text-xs leading-5 text-foreground/70 tabular-nums">
      {children}
    </div>
  )
}

function KpiCard({
  label,
  icon,
  tone,
  value,
  children,
}: {
  label: string
  icon: ReactNode
  tone: keyof typeof KPI_TONE
  value: ReactNode
  children: ReactNode
}) {
  const style = KPI_TONE[tone]
  return (
    <Frame dense>
      <FramePanel
        className={cn(
          "flex h-full min-h-23 flex-col gap-2.5 px-4 py-3.5",
          style.panel
        )}
      >
        <span className="flex items-center gap-2 text-xs text-foreground/70">
          <IconTile variant="soft" size="xs" className={style.tile}>
            {icon}
          </IconTile>
          {label}
        </span>
        <span
          className={cn(
            "text-[21px] leading-none font-semibold tracking-tight tabular-nums @2xl:text-2xl",
            style.ink
          )}
        >
          {value}
        </span>
        <Footnote>{children}</Footnote>
      </FramePanel>
    </Frame>
  )
}

function Unit() {
  return <span className="ml-0.5 align-baseline text-sm font-medium">家</span>
}

export function SupplierKpiCards({
  stats,
  coverage,
}: {
  stats: SupplierStats
  coverage: SupplierCoverage
}) {
  const ungraded = stats.gradeCounts.find((item) => item.grade === "未分级")?.n ?? 0
  const graded = stats.total - ungraded
  const certRate = stats.total ? (coverage.certCoverage / stats.total) * 100 : 0
  const rateText = `${certRate.toFixed(1)}%`
  const nonDesignated = stats.total - stats.designated

  return (
    <div className="@container w-full">
      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        <KpiCard
          label="供应商总数"
          icon={<Building2 />}
          tone="muted"
          value={stats.total}
        >
          <span>
            定点 {stats.designated} · 非定点 {nonDesignated}
          </span>
        </KpiCard>

        <KpiCard
          label="已分级"
          icon={<Layers />}
          tone="info"
          value={graded}
        >
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {GRADE_META.map((item) => {
              const count =
                stats.gradeCounts.find((grade) => grade.grade === item.grade)?.n ?? 0
              return (
                <span key={item.grade} className="inline-flex items-center gap-1">
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  {item.short} {count}
                </span>
              )
            })}
            <span>未分级 {ungraded}</span>
          </span>
        </KpiCard>

        <KpiCard
          label="资质覆盖"
          icon={<ShieldCheck />}
          tone="success"
          value={
            <>
              {coverage.certCoverage}
              <Unit />
            </>
          }
        >
          <Progress
            value={certRate}
            aria-label="资质覆盖率"
            className="h-1 [&_[data-slot=progress-indicator]]:bg-success [&>span:not([data-slot])]:hidden"
          />
          <span>
            有效 {stats.certDocs - stats.certExpired} 张 · 已过期 {stats.certExpired} 张 · 覆盖{" "}
            {rateText}
          </span>
        </KpiCard>

        <KpiCard
          label="资料待完善"
          icon={<TriangleAlert />}
          tone="warning"
          value={
            <>
              {coverage.nameOnly}
              <Unit />
            </>
          }
        >
          <span>仅有名称：无分级 · 无联系人 · 无地址</span>
        </KpiCard>
      </div>
    </div>
  )
}
