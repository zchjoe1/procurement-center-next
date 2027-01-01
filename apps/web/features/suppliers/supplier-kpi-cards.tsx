import { Building2, Layers, ShieldCheck, TriangleAlert } from "lucide-react"

import { Progress } from "@/components/reui/progress"

import { KpiCard } from "./kpi-card"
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
      <div className="no-scrollbar flex snap-x snap-mandatory scroll-smooth items-stretch gap-4 overflow-x-auto @2xl:grid @2xl:grid-cols-4 @2xl:snap-none @2xl:overflow-visible">
        <KpiCard
          className="w-72 shrink-0 snap-start @2xl:w-full"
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
          className="w-72 shrink-0 snap-start @2xl:w-full"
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
          className="w-72 shrink-0 snap-start @2xl:w-full"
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
          <div className="bg-muted h-1 w-full overflow-hidden rounded-md">
            <Progress
              value={certRate}
              aria-label="资质覆盖率"
              className="bg-success h-full rounded-md"
            />
          </div>
          <span>
            有效 {stats.certDocs - stats.certExpired} 张 · 已过期 {stats.certExpired} 张 · 覆盖{" "}
            {rateText}
          </span>
        </KpiCard>

        <KpiCard
          className="w-72 shrink-0 snap-start @2xl:w-full"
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
