"use client"

import Link from "next/link"
import {
  ArrowLeftIcon,
  BookOpenIcon,
  CircleCheckIcon,
  CircleDotIcon,
  LayersIcon,
} from "lucide-react"

import { VerificationSection } from "@/components/blocks/form-6/components/verification-section"
import { Stats } from "@/components/blocks/stats-12/stats"
import { type CardData } from "@/components/blocks/stats-12/data"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"

import type { StandardDetail } from "./data"
import { InfoGrid } from "./info-grid"
import { PreviewCard } from "./preview-card"
import {
  buildExtraRows,
  buildOverviewRows,
  buildSourceRows,
  gradeLabelOf,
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

  const isActive = detail.status === "active"
  const fileUrl =
    detail.docId && !detail.fileMissing
      ? `/api/standards/file?name=${encodeURIComponent(detail.filePath)}`
      : ""
  // ReUI stats-12 原版四格：彩色图标 + 大数字 + 状态 Badge，只换真数据。
  const cards: CardData[] = [
    {
      icon: <BookOpenIcon aria-hidden="true" />,
      iconBg: "text-blue-600 dark:text-blue-400",
      value: detail.materialName || "未登记材料",
      label: "材料名称",
      info: (
        <Badge variant="info-light">
          {detail.standardNo || "标准号未登记"}
        </Badge>
      ),
    },
    {
      icon: isActive ? (
        <CircleCheckIcon aria-hidden="true" />
      ) : (
        <CircleDotIcon aria-hidden="true" />
      ),
      iconBg: isActive
        ? "text-emerald-600 dark:text-emerald-400"
        : "text-amber-600 dark:text-amber-400",
      value: isActive ? "生效中" : detail.status || "未登记",
      label: "标准状态",
      info: (
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <Badge variant={isActive ? "success-light" : "warning-light"}>
            适用范围
          </Badge>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {detail.scope || "适用范围未登记"}
          </p>
        </div>
      ),
    },
    {
      icon: detail.replaces ? (
        <CircleDotIcon aria-hidden="true" />
      ) : (
        <CircleCheckIcon aria-hidden="true" />
      ),
      iconBg: detail.replaces
        ? "text-amber-600 dark:text-amber-400"
        : "text-emerald-600 dark:text-emerald-400",
      value: detail.replaces ? "替代版" : "现行标准",
      label: "版本关系",
      info: (
        <Badge variant={detail.replaces ? "warning-light" : "info-light"}>
          {detail.replaces || "无替代关系"}
        </Badge>
      ),
    },
    {
      icon: <LayersIcon aria-hidden="true" />,
      iconBg: "text-blue-600 dark:text-blue-400",
      value: `${detail.chem.rows.length} / ${detail.chem.columns.length}`,
      label: "牌号 / 成分项",
      info: (
        <Badge
          variant="success-light"
          className="h-auto max-w-full py-1 text-center leading-tight whitespace-normal"
        >
          {gradeLabel}
        </Badge>
      ),
    },
  ]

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
      <Stats cards={cards} />

      <div className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 @4xl:col-span-2">
          <VerificationSection
            title="化学成分"
            description={`表1 · ${detail.chem.note || "质量分数 %"}`}
            action={null}
            dense
          >
            <SpecMatrix table={detail.chem} />
          </VerificationSection>

          <VerificationSection
            title="粒度要求"
            description={`表2 · ${detail.particle.note || "通过率 %"}`}
            action={null}
            dense
          >
            <SpecMatrix table={detail.particle} />
          </VerificationSection>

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
