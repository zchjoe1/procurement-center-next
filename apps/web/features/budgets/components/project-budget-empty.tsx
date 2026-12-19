"use client"

import { Button } from "@/components/ui/button"
import { UI_ICONS } from "./icons"
import { StateMessage } from "./value-faces"

export type ProjectBudgetEmptyProps = {
  failed: boolean
  isEmpty: boolean
  onRetry: () => void
  onReload: () => void
  onClearFilters: () => void
}

/** No results comes from the query; empty and error from the data itself. */
export function ProjectBudgetEmpty({
  failed,
  isEmpty,
  onRetry,
  onReload,
  onClearFilters,
}: ProjectBudgetEmptyProps) {
  return failed ? (
    <StateMessage
      icon={UI_ICONS.warning}
      title="库存数据加载失败"
      description="取数失败，请稍后重试。"
      action={
        <Button
          type="button"
          variant="outline"
          className="text-foreground"
          onClick={onRetry}
        >
          {UI_ICONS.retry}
          重试
        </Button>
      }
    />
  ) : isEmpty ? (
    <StateMessage
      icon={UI_ICONS.reserve}
      title="暂无库存数据"
      description="等待上游同步后再来看。"
      action={
        <Button type="button" onClick={onReload}>
          {UI_ICONS.plus}
          刷新
        </Button>
      }
    />
  ) : (
    <StateMessage
      icon={UI_ICONS.searchEmpty}
      title="没有匹配的物料"
      description="换个筛选条件或清除搜索。"
      action={
        <Button
          type="button"
          variant="outline"
          className="text-foreground"
          onClick={onClearFilters}
        >
          {UI_ICONS.clearFilter}
          清除筛选
        </Button>
      }
    />
  )
}

export type ProjectBudgetLoadStateProps = {
  error: string | null
  onReload: () => void
}

/** 取数失败或还没回来时，不再展示演示行；给可读占位和显式重试。 */
export function ProjectBudgetLoadState({
  error,
  onReload,
}: ProjectBudgetLoadStateProps) {
  return (
    <div className="flex w-full flex-1 items-start justify-center p-4">
      <StateMessage
        icon={UI_ICONS.warning}
        title={error ? "库存数据加载失败" : "正在加载库存"}
        description={
          error
            ? `取数失败：${error}。请重试，或稍后再看。`
            : "正在从采购中心读取库存…"
        }
        action={
          error ? (
            <Button
              type="button"
              variant="outline"
              onClick={onReload}
            >
              {UI_ICONS.retry}
              重试
            </Button>
          ) : undefined
        }
      />
    </div>
  )
}
