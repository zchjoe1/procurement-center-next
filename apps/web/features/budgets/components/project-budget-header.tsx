"use client"

import type { RefObject } from "react"
import {
  FrameDescription,
  FrameHeader,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"
import { FileText, RefreshCwIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { PROJECT } from "./data"
import { ICON_ON_PHONE, UI_ICONS } from "./icons"
import { formatInventoryTime } from "./project-budget-io"

export type ProjectBudgetHeaderProps = {
  title?: string
  description?: string
  inventory: boolean
  updatedAt?: string | null
  syncing: boolean
  addLineRef: RefObject<HTMLButtonElement | null>
  onSync: () => void
  onAddLine: (origin: HTMLElement) => void
}

export function ProjectBudgetHeader({
  title,
  description,
  inventory,
  updatedAt,
  syncing,
  addLineRef,
  onSync,
  onAddLine,
}: ProjectBudgetHeaderProps) {
  return (
    <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <IconTile size="sm" aria-hidden="true">
          <FileText />
        </IconTile>
        <div className="flex min-w-0 flex-col gap-px">
          <FrameTitle>{title ?? "Project Budget"}</FrameTitle>
          {/* The launch date is the Launch tile's. */}
          <FrameDescription className="text-xs">
            {description ?? PROJECT.name}
          </FrameDescription>
        </div>
      </div>
      <div className="flex items-center gap-3">
        {inventory && updatedAt ? (
          <span className="text-xs text-muted-foreground tabular-nums">
            更新于 {formatInventoryTime(updatedAt)}
          </span>
        ) : null}
        {inventory ? (
          // 数据从上游同步来，不提供「新增一行」。按钮与质量分析页同款：
          // 刷新图标在同步中旋转，文案随之变成「同步中…」。
          <Button
            type="button"
            className={cn(ICON_ON_PHONE, "min-w-7 sm:min-w-[92px]")}
            aria-label="上传同步"
            onClick={onSync}
            disabled={syncing}
          >
            {syncing ? (
              <Spinner aria-hidden="true" className="size-4" />
            ) : (
              <RefreshCwIcon className="size-4" aria-hidden="true" />
            )}
            <span className="max-sm:sr-only">
              {syncing ? "同步中…" : "上传同步"}
            </span>
          </Button>
        ) : (
          <Button
            ref={addLineRef}
            type="button"
            className={ICON_ON_PHONE}
            aria-label="Add Line"
            onClick={(event) => onAddLine(event.currentTarget)}
          >
            {UI_ICONS.plus}
            <span className="max-sm:sr-only">Add Line</span>
          </Button>
        )}
      </div>
    </FrameHeader>
  )
}
