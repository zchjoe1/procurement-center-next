"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeftIcon,
  CopyIcon,
  RefreshCwIcon,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import type { QualityDetail } from "@/lib/quality-data"

// 纯操作条：身份（委托号/判定/物料）已并进概览第一格，这里只留真操作（返回/重新读取/复制），
// 避免与概览和「批次信息」卡重复。原块的审批/重试/暂停属运行控制，本页用不上，删掉。

export function QualityHeader({ detail }: { detail: QualityDetail }) {
  const router = useRouter()

  function handleCopyEntrust() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(detail.entrustNo)
    }

    toast.success("委托编号已复制", {
      description: detail.entrustNo,
    })
  }

  return (
    // 与标准详情头部一致：操作整体右对齐，返回放右上角；
    // 手机端把「重新读取」收进更多菜单，避免右上角挤三个按钮。
    <header className="flex flex-wrap items-center justify-end gap-3">
      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          nativeButton={false}
          render={<Link href="/analysis/quality" />}
        >
          <ArrowLeftIcon aria-hidden="true" />
          返回质量分析
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="hidden md:inline-flex"
          onClick={() => router.refresh()}
        >
          <RefreshCwIcon className="size-4" aria-hidden="true" />
          重新读取
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="更多操作"
              />
            }
          >
            <CopyIcon className="size-4" aria-hidden="true" />
          </DropdownMenuTrigger>

          <DropdownMenuContent align="end" sideOffset={8} className="w-48">
            <DropdownMenuGroup>
              <DropdownMenuItem
                className="md:hidden"
                onClick={() => router.refresh()}
              >
                <RefreshCwIcon className="opacity-60" aria-hidden="true" />
                重新读取
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleCopyEntrust}>
                <CopyIcon className="opacity-60" aria-hidden="true" />
                复制委托编号
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
