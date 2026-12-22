import {
  BoxesIcon,
  CircleDotIcon,
  ClipboardListIcon,
  ListChecksIcon,
} from "lucide-react"

import type { InfoRowItem } from "@/components/blocks/form-6/components/verification-section"
import type { MaterialStandard, QualityDetail } from "@/lib/quality-data"

function DetailValue({
  icon,
  children,
}: {
  icon: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground">
      <span className="flex shrink-0 items-center text-muted-foreground">
        {icon}
      </span>
      <span className="min-w-0 break-words">{children}</span>
    </span>
  )
}

/** 左栏/右栏信息卡共用的两列 Data Grid 行（检测信息）。 */
export function qualityFactRows(detail: QualityDetail): InfoRowItem[] {
  return [
    {
      label: "样品总数",
      value: (
        <DetailValue
          icon={<ClipboardListIcon className="size-4" aria-hidden="true" />}
        >
          {detail.sampleIds.length ? `${detail.sampleIds.length} 个` : "—"}
        </DetailValue>
      ),
    },
    {
      label: "检测项数",
      value: (
        <DetailValue
          icon={<ListChecksIcon className="size-4" aria-hidden="true" />}
        >
          {detail.items.length ? `${detail.items.length} 项` : "—"}
        </DetailValue>
      ),
    },
    {
      label: "LIMS 状态",
      value: (
        <DetailValue
          icon={<CircleDotIcon className="size-4" aria-hidden="true" />}
        >
          {detail.status || "—"}
        </DetailValue>
      ),
    },
    {
      label: "检测备注",
      value: (
        <span className="block min-w-0 text-sm leading-relaxed font-medium break-words whitespace-pre-wrap text-foreground">
          {detail.remark || "—"}
        </span>
      ),
    },
  ]
}

/** 「参照标准」匹配到标准时的两行；未匹配由页面保留原文空态。 */
export function qualityStandardRows(
  standard: MaterialStandard | null
): InfoRowItem[] {
  if (!standard) return []
  return [
    {
      label: "标准编号",
      value: (
        <DetailValue icon={<BoxesIcon className="size-4" aria-hidden="true" />}>
          {standard.standardNo}
        </DetailValue>
      ),
    },
    {
      label: "材料名称",
      value: <DetailValue icon={null}>{standard.materialName}</DetailValue>,
    },
  ]
}
