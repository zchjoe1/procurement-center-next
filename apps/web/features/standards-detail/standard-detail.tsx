"use client"

import Link from "next/link"
import {
  ArrowLeftIcon,
  BookOpenIcon,
  CircleCheckIcon,
  CircleDotIcon,
  LayersIcon,
} from "lucide-react"

import { KpiCard } from "@/features/suppliers/kpi-card"
import { VerificationSection } from "@/components/blocks/form-6/components/verification-section"
import { Button } from "@/components/ui/button"

import type { StandardDetail } from "./data"
import { InfoGrid } from "./info-grid"
import { PreviewCard } from "./preview-card"
import {
  buildExtraRows,
  buildOverviewRows,
  buildSourceRows,
  gradeLabelOf,
  summarizeGradeLabel,
} from "./standard-info-rows"
import { SpecMatrix } from "./spec-grid"
import { StandardWriteActions } from "./standard-write-actions"

/**
 * 标准详情整页：顶部四格用 ReUI registry 的 stats-12 原版 → 主栏 2/3 核心表格
 * → 侧栏 1/3 元信息小卡。窄屏靠容器查询落回单列。化学成分/粒度解析不动。
 */

export function StandardDetailView({ detail }: { detail: StandardDetail }) {
  // 牌号以化学成分表的实际行为准：base 牌号也在这张表里，不能只取 grade 字段的变体。
  const gradeLabel = gradeLabelOf(detail)
  const overviewRows = buildOverviewRows(detail, gradeLabel)
  const sourceRows = buildSourceRows(detail)
  const extraRows = buildExtraRows(detail)

  const gradeCount = detail.chemTables.reduce((n, t) => n + t.rows.length, 0)
  const chemColCount = new Set(detail.chemTables.flatMap((t) => t.columns)).size
  const isActive = detail.status === "active"
  const fileUrl =
    detail.docId && !detail.fileMissing
      ? `/api/standards/file?name=${encodeURIComponent(detail.filePath)}`
      : ""

  return (
    <div className="@container flex w-full flex-col gap-4 px-1 py-2">
      {/* 右上角操作区（同老项目详情页头部：返回在左、编辑/删除在右） */}
      <div className="flex w-full items-center justify-end gap-2 px-1">
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          nativeButton={false}
          render={<Link href="/ledger/standards" />}
        >
          <ArrowLeftIcon aria-hidden="true" />
          返回标准知识库
        </Button>
        <StandardWriteActions detail={detail} />
      </div>
      <div className="no-scrollbar flex snap-x snap-mandatory scroll-smooth items-stretch gap-4 overflow-x-auto sm:grid sm:grid-cols-2 sm:snap-none lg:grid-cols-4 sm:overflow-visible">
        <KpiCard
          className="w-72 shrink-0 snap-start sm:w-full"
          label="材料名称"
          icon={<BookOpenIcon />}
          tone="muted"
          value={detail.materialName || "未登记材料"}
        >
          <span>标准号：{detail.standardNo || "未登记"}</span>
        </KpiCard>
        <KpiCard
          className="w-72 shrink-0 snap-start sm:w-full"
          label="标准状态"
          icon={isActive ? <CircleCheckIcon /> : <CircleDotIcon />}
          tone={isActive ? "success" : "warning"}
          value={isActive ? "生效中" : detail.status || "未登记"}
        >
          <span>适用范围：{detail.scope || "未登记"}</span>
        </KpiCard>
        <KpiCard
          className="w-72 shrink-0 snap-start sm:w-full"
          label="版本关系"
          icon={detail.replaces ? <CircleDotIcon /> : <CircleCheckIcon />}
          tone={detail.replaces ? "warning" : "info"}
          value={detail.replaces ? "替代版" : "现行标准"}
        >
          <span>{detail.replaces || "无替代关系"}</span>
        </KpiCard>
        <KpiCard
          className="w-72 shrink-0 snap-start sm:w-full"
          label="牌号 / 成分项"
          icon={<LayersIcon />}
          tone="info"
          value={`${gradeCount} / ${chemColCount}`}
        >
          <span title={gradeLabel}>{summarizeGradeLabel(gradeLabel)}</span>
        </KpiCard>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 @4xl:col-span-2">
          {detail.chemTables.length > 1 ? (
            detail.chemTables.map((table, idx) => (
              <VerificationSection
                key={`${table.title}-${idx}`}
                title={table.title.replace(/\s*[％%]\s*$/, "")}
                description={table.note || "质量分数 %"}
                action={null}
                dense
              >
                <SpecMatrix table={table} variantAnchor={detail.materialName} />
              </VerificationSection>
            ))
          ) : (
            <VerificationSection
              title="化学成分"
              description={`表1 · ${detail.chem.note || "质量分数 %"}`}
              action={null}
              dense
            >
              <SpecMatrix table={detail.chem} variantAnchor={detail.materialName} />
            </VerificationSection>
          )}

          {detail.particle.columns.length > 0 ? (
            <VerificationSection
              title="粒度要求"
              description={`表2 · ${detail.particle.note || "通过率 %"}`}
              action={null}
              dense
            >
              <SpecMatrix table={detail.particle} variantAnchor={detail.materialName} />
            </VerificationSection>
          ) : null}

          <VerificationSection
            title="机械性能 / 公差"
            description="该标准登记的其他技术约束"
            action={null}
            dense
          >
            <InfoGrid rows={extraRows} />
          </VerificationSection>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <VerificationSection
            title="概览"
            description="标准元信息与归属"
            action={null}
            dense
          >
            <InfoGrid rows={overviewRows} />
          </VerificationSection>

          <VerificationSection
            title="备注"
            description="检验、仲裁与验收约定"
            action={null}
            dense
          >
            <div className="px-4 py-4 text-sm leading-7 text-muted-foreground">
              {detail.remark || "未登记备注"}
            </div>
          </VerificationSection>

          <VerificationSection
            title="原件与版本"
            description="PDF 原件由旧系统标准库托管"
            action={null}
            dense
          >
            <InfoGrid rows={sourceRows} />
          </VerificationSection>

          {fileUrl ? (
            <PreviewCard
              url={fileUrl}
              fileName={detail.fileName}
              docPage={detail.docPage}
              dense
            />
          ) : null}
        </div>
      </div>
    </div>
  )
}
