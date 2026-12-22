import type { ReactNode } from "react"

import { Frame, FramePanel } from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"

import { KPI_TONE, type KpiTone } from "./supplier-kpi-tone"

/**
 * 供应商页顶部四卡的通用卡壳（ReUI Frame dense + IconTile soft + 语义色数字）。
 * 卡底 5% 淡色 + 30% 边框 + 语义墨色，数字用 tabular-nums；脚注放补充说明。
 * 标准库 / 标准详情 / 质量分析共用这一套，保持四卡观感一致。
 */
export function KpiCard({
  label,
  icon,
  tone,
  value,
  children,
  className,
}: {
  label: string
  icon: ReactNode
  tone: KpiTone
  value: ReactNode
  children?: ReactNode
  className?: string
}) {
  const style = KPI_TONE[tone]
  return (
    <Frame dense className={className}>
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
        {children ? (
          <div className="mt-auto flex min-w-0 flex-col gap-2 text-xs leading-5 text-foreground/70 tabular-nums">
            {children}
          </div>
        ) : null}
      </FramePanel>
    </Frame>
  )
}
