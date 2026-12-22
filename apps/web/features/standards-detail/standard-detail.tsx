"use client"

import Link from "next/link"
import {
  ArrowLeftIcon,
  BookOpenIcon,
  CircleCheckIcon,
  CircleDotIcon,
  LayersIcon,
} from "lucide-react"

import {
  InfoRows,
  VerificationSection,
  type InfoRowItem,
} from "@/components/blocks/form-6/components/verification-section"
import { Stats } from "@/components/blocks/stats-12/stats"
import { type CardData } from "@/components/blocks/stats-12/data"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import {
  parseOtherIndicators,
  type SpecTable,
  type StandardDetail,
} from "./data"
import { PreviewCard } from "./preview-card"
import { StandardWriteActions } from "./standard-write-actions"

/**
 * 标准详情整页：顶部四格用 ReUI registry 的 stats-12 原版 → 主栏 2/3 核心表格
 * → 侧栏 1/3 元信息小卡。窄屏靠容器查询落回单列。化学成分/粒度解析不动。
 */

/** comparison-1 的分组表格语言：sticky 首列 + 横向可滚，指标按列、牌号按行。用 ui/table 基础件。 */
const SPEC_COL_MIN_PX = 108
const SPEC_GRADE_COL_PX = 160

function SpecMatrix({ table }: { table: SpecTable }) {
  if (table.columns.length === 0) {
    return (
      <Empty className="m-4 rounded-md border border-dashed border-border py-8">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <LayersIcon />
          </EmptyMedia>
          <EmptyTitle>未登记{table.title}数据</EmptyTitle>
          <EmptyDescription>该标准暂未提供{table.title}，以标准原文为准。</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  // 单牌号标准（grade 全空）不占牌号列，否则 9 列成分被压进剩余宽度互相挤压；
  // 列多时按「每列最小宽 + sticky 牌号列」撑开，外层横向滚动（同 comparison-1 原版）。
  const hasGrade = table.rows.some((row) => row.grade.trim() !== "")
  const minWidth =
    (hasGrade ? SPEC_GRADE_COL_PX : 0) + table.columns.length * SPEC_COL_MIN_PX
  return (
    <div className="w-full">
      <p className="text-muted-foreground px-4 pt-2 text-xs sm:hidden">
        左右滑动查看全部列
      </p>
      <div className="w-full overflow-x-auto">
        <Table
          className="table-fixed border-t border-border text-sm"
          style={{ minWidth }}
        >
        <colgroup>
          {hasGrade ? <col className="w-40" /> : null}
          {table.columns.map((column) => (
            <col key={column} />
          ))}
        </colgroup>
        <TableHeader>
          <TableRow className="border-border hover:bg-transparent">
            {hasGrade ? (
              <TableHead
                scope="col"
                className="sticky left-0 z-20 h-auto bg-muted px-4 py-2 text-left font-medium after:pointer-events-none after:absolute after:inset-y-0 after:right-0 after:w-px after:bg-border after:content-['']"
              >
                牌号
              </TableHead>
            ) : null}
            {table.columns.map((column, columnIndex) => (
              <TableHead
                key={column}
                scope="col"
                className={
                  "h-auto border-l border-border px-4 py-2 text-right font-medium whitespace-nowrap" +
                  (!hasGrade && columnIndex === 0 ? " border-l-0" : "")
                }
              >
                {column}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.map((row, index) => (
            <TableRow key={`${row.grade}-${index}`} className="border-border">
              {hasGrade ? (
                <TableHead
                  scope="row"
                  className="sticky left-0 z-20 h-auto bg-background px-4 py-2 text-left font-medium after:pointer-events-none after:absolute after:inset-y-0 after:right-0 after:w-px after:bg-border after:content-['']"
                >
                  {row.grade || "—"}
                </TableHead>
              ) : null}
              {row.values.map((value, valueIndex) => (
                <TableCell
                  key={valueIndex}
                  className={
                    "border-l border-border px-4 py-2 text-right whitespace-nowrap tabular-nums" +
                    (!hasGrade && valueIndex === 0 ? " border-l-0" : "")
                  }
                >
                  {value || "—"}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
        </Table>
      </div>
    </div>
  )
}

export function StandardDetailView({ detail }: { detail: StandardDetail }) {
  // 牌号以化学成分表的实际行为准：base 牌号也在这张表里，不能只取 grade 字段的变体。
  const gradeNames = [
    ...new Set(detail.chem.rows.map((row) => row.grade.trim()).filter(Boolean)),
  ]
  const gradeLabel = gradeNames.join("、") || detail.grade || "按化学成分表取值"

  const overviewRows: InfoRowItem[] = [
    {
      label: "标准编号",
      value: <span className="font-mono">{detail.standardNo}</span>,
    },
    { label: "材料名称", value: detail.materialName },
    {
      label: "品类 / 子类",
      value: `${detail.category} · ${detail.subcategory}`,
    },
    { label: "牌号", value: gradeLabel },
    {
      label: "替代标准",
      value: detail.replaces ? (
        <span className="font-mono">{detail.replaces}</span>
      ) : (
        "无"
      ),
    },
    { label: "生效日期", value: detail.effectiveDate || "未登记" },
    { label: "更新日期", value: detail.updatedAt || "未登记" },
  ]

  const sourceRows: InfoRowItem[] = [
    { label: "原件文件", value: detail.fileName || "未登记" },
    {
      label: "原件状态",
      value: detail.fileMissing
        ? "文件缺失"
        : detail.docId
          ? "已归档"
          : "未归档",
    },
    { label: "文档编号", value: detail.docId ? String(detail.docId) : "—" },
    {
      label: "版本",
      value: detail.replaces
        ? `${detail.standardNo} → 替代 ${detail.replaces}`
        : detail.standardNo,
    },
  ]

  const otherItems = parseOtherIndicators(detail.otherIndicators)
  const otherIndicatorsValue = otherItems ? (
    <span className="flex flex-col gap-1">
      {otherItems.map((item, index) => (
        <span key={`${item.name}-${index}`}>
          {item.name}：{item.cond}
        </span>
      ))}
    </span>
  ) : (
    detail.otherIndicators || "无此项要求"
  )

  const extraRows: InfoRowItem[] = [
    { label: "机械性能", value: detail.mechanical || "无此项要求" },
    { label: "公差", value: detail.tolerance || "无此项要求" },
    { label: "尺寸", value: detail.dimension || "无此项要求" },
    { label: "其他指标", value: otherIndicatorsValue },
  ]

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
          >
            <SpecMatrix table={detail.chem} />
          </VerificationSection>

          <VerificationSection
            title="粒度要求"
            description={`表2 · ${detail.particle.note || "通过率 %"}`}
            action={null}
          >
            <SpecMatrix table={detail.particle} />
          </VerificationSection>

          <VerificationSection
            title="机械性能 / 公差"
            description="该标准登记的其他技术约束"
            action={null}
          >
            <InfoRows rows={extraRows} />
          </VerificationSection>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <VerificationSection
            title="概览"
            description="标准元信息与归属"
            action={null}
          >
            <InfoRows rows={overviewRows} />
          </VerificationSection>

          <VerificationSection
            title="备注"
            description="检验、仲裁与验收约定"
            action={null}
          >
            <div className="px-4 py-4 text-sm leading-7 text-muted-foreground">
              {detail.remark || "未登记备注"}
            </div>
          </VerificationSection>

          <VerificationSection
            title="原件与版本"
            description="PDF 原件由旧系统标准库托管"
            action={null}
          >
            <InfoRows rows={sourceRows} />
          </VerificationSection>

          {fileUrl ? (
            <PreviewCard
              url={fileUrl}
              fileName={detail.fileName}
              docPage={detail.docPage}
            />
          ) : null}
        </div>
      </div>

    </div>
  )
}
