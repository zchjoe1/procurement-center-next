"use client"

import { Badge, type BadgeProps } from "@/components/reui/badge"
import { cn } from "cn"

import type { IMember } from "./data"

/**
 * 用户概览条，照 Signal Accounts 的 IntentCards：
 * 容器内一排四张紧凑指标卡（桌面四列、窄屏横滑吸附），
 * 每张卡 = 状态徽标 + 右侧说明 + 数量 + 点阵占比 + 百分比。
 * 待审批卡可点击，复用原有「查看待审批」筛选（状态=待审批）。
 */

const MAX_CELLS = 40

function CellMeter({
  part,
  whole,
  fill,
  wash,
}: {
  part: number
  whole: number
  fill: string
  wash: string
}) {
  const cells = Math.min(whole, MAX_CELLS)
  const filled = whole === 0 ? 0 : Math.round((part / whole) * cells)
  return (
    <span
      aria-hidden="true"
      className="flex min-w-0 flex-1 items-center gap-0.5"
    >
      {Array.from({ length: cells }, (_, index) => (
        <span
          key={index}
          className={cn(
            "aspect-square max-w-2 min-w-0 flex-1 rounded-full",
            index < filled ? fill : wash
          )}
        />
      ))}
    </span>
  )
}

type OverviewItem = {
  key: string
  label: string
  count: number
  meta: string
  variant: NonNullable<BadgeProps["variant"]>
  dot: string
  fill: string
  wash: string
  onClick?: () => void
  actionLabel?: string
}

export function MembersOverview({
  members,
  onShowPending,
}: {
  members: IMember[]
  onShowPending: () => void
}) {
  const total = members.length
  const pending = members.filter((member) => member.rawStatus === "pending").length
  const admins = members.filter((member) => member.rawRole === "admin").length
  const approved = members.filter(
    (member) => member.rawStatus === "approved"
  ).length

  const items: OverviewItem[] = [
    {
      key: "total",
      label: "总用户",
      count: total,
      meta: "全部账号",
      variant: "primary-light",
      dot: "bg-primary",
      fill: "bg-foreground/75",
      wash: "bg-foreground/15",
    },
    {
      key: "pending",
      label: "待审批",
      count: pending,
      meta: pending > 0 ? "点击筛选" : "暂无待审批",
      variant: "warning-light",
      dot: "bg-warning",
      fill: "bg-warning",
      wash: "bg-warning/25",
      ...(pending > 0
        ? { onClick: onShowPending, actionLabel: "筛选待审批用户" }
        : {}),
    },
    {
      key: "admin",
      label: "管理员",
      count: admins,
      meta: "后台权限",
      variant: "info-light",
      dot: "bg-info",
      fill: "bg-info",
      wash: "bg-info/20",
    },
    {
      key: "approved",
      label: "正常",
      count: approved,
      meta: "可正常登录",
      variant: "success-light",
      dot: "bg-success",
      fill: "bg-success",
      wash: "bg-success/20",
    },
  ]

  return (
    <div className="@container/overview border-b px-(--frame-panel-header-px) py-2.5">
      <div className="no-scrollbar -m-1 flex w-full snap-x snap-mandatory items-stretch gap-2 overflow-x-auto p-1 @2xl/overview:grid @2xl/overview:grid-cols-4 @2xl/overview:overflow-visible">
        {items.map((item) => {
          const share =
            total === 0 ? 0 : Math.round((item.count / total) * 100)
          const className =
            "@container/card flex w-64 min-w-0 shrink-0 snap-start flex-col items-stretch justify-start gap-2 border border-border bg-transparent p-2.5 text-start font-normal @2xl/overview:w-auto"
          const body = (
            <>
              <span className="flex min-w-0 items-center justify-between gap-2">
                <Badge variant={item.variant}>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      item.dot
                    )}
                  />
                  {item.label}
                </Badge>
                <span className="truncate text-xs text-muted-foreground">
                  {item.meta}
                </span>
              </span>
              <span className="flex min-h-6 min-w-0 items-center gap-2">
                <span className="text-xl leading-none font-semibold tracking-tight text-foreground tabular-nums">
                  {item.count}
                </span>
                <CellMeter
                  part={item.count}
                  whole={total}
                  fill={item.fill}
                  wash={item.wash}
                />
                <span className="w-8 shrink-0 text-end text-xs text-muted-foreground tabular-nums">
                  {share}%
                </span>
              </span>
            </>
          )

          return item.onClick ? (
            <button
              key={item.key}
              type="button"
              aria-label={item.actionLabel}
              onClick={item.onClick}
              className={cn(
                className,
                "cursor-pointer transition-colors hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              )}
            >
              {body}
            </button>
          ) : (
            <div key={item.key} className={className}>
              {body}
            </div>
          )
        })}
      </div>
    </div>
  )
}
