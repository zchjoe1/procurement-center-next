import type { BadgeProps } from "@/components/reui/badge"

/**
 * 台账状态色单一映射：健康条、桌面表格、手机卡片共用同一套语义色。
 * 生效=紫(info)、审批通过=绿(success)、审批中=黄(warning)、其余=灰。
 */
export const CONTRACT_STATUS_VARIANT: Record<string, BadgeProps["variant"]> = {
  "1": "info-light",
  "3": "success-light",
  "2": "warning-light",
}

export const INVOICE_STATUS_VARIANT: Record<string, BadgeProps["variant"]> = {
  "3": "success-light",
  "2": "warning-light",
}

export const CONTRACT_HEALTH_SEGMENTS = [
  {
    code: "1",
    label: "生效",
    dot: "bg-info",
    indicator: "**:data-[slot=progress-indicator]:bg-info",
  },
  {
    code: "3",
    label: "审批通过",
    dot: "bg-success",
    indicator: "**:data-[slot=progress-indicator]:bg-success",
  },
  {
    code: "2",
    label: "审批中",
    dot: "bg-warning",
    indicator: "**:data-[slot=progress-indicator]:bg-warning",
  },
  {
    code: "other",
    label: "其他",
    dot: "bg-muted-foreground/40",
    indicator: "**:data-[slot=progress-indicator]:bg-muted-foreground/40",
  },
] as const
