import type { InfoRowItem } from "@/components/blocks/form-6/components/verification-section"

import { parseOtherIndicators, type StandardDetail } from "./data"

/** Grade label shared by the overview card and the overview grid row. */
export function gradeLabelOf(detail: StandardDetail): string {
  const names = [
    ...new Set(detail.chem.rows.map((row) => row.grade.trim()).filter(Boolean)),
  ]
  return names.join("、") || detail.grade || "按化学成分表取值"
}

/** 牌号多时只在卡片/概览行显示前几个，悬停 title 保留全量，避免四卡被拉长。 */
export function summarizeGradeLabel(label: string, limit = 6): string {
  const names = label.split("、").filter(Boolean)
  if (names.length <= limit) return label
  return `${names.slice(0, limit).join("、")} 等 ${names.length} 个`
}

export function buildOverviewRows(
  detail: StandardDetail,
  gradeLabel = gradeLabelOf(detail)
): InfoRowItem[] {
  return [
    {
      label: "标准编号",
      value: <span className="font-mono">{detail.standardNo}</span>,
    },
    { label: "材料名称", value: detail.materialName },
    {
      label: "品类 / 子类",
      value: `${detail.category} · ${detail.subcategory}`,
    },
    {
      label: "牌号",
      value: <span title={gradeLabel}>{summarizeGradeLabel(gradeLabel)}</span>,
    },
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
}

export function buildSourceRows(detail: StandardDetail): InfoRowItem[] {
  return [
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
}

export function buildExtraRows(detail: StandardDetail): InfoRowItem[] {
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

  return [
    { label: "机械性能", value: detail.mechanical || "无此项要求" },
    { label: "公差", value: detail.tolerance || "无此项要求" },
    { label: "尺寸", value: detail.dimension || "无此项要求" },
    { label: "其他指标", value: otherIndicatorsValue },
  ]
}
