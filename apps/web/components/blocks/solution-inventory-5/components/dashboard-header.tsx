"use client"

import { Badge } from "@/components/reui/badge"

import { Button } from "@/components/ui/button"
import { CalendarIcon, DownloadIcon, PlusIcon } from "lucide-react"

export function DashboardHeader() {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 flex-col">
        <div className="flex items-center gap-2">
          <h1 className="text-foreground text-2xl font-semibold tracking-tight sm:text-3xl">
            采购分析
          </h1>
          <Badge variant="secondary" size="sm" radius="full" className="tabular-nums">
            采购概要
          </Badge>
        </div>
        <p className="text-muted-foreground mt-1 text-sm">
          采购金额、趋势与供应商动态全览
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button variant="outline" size="sm">
          <CalendarIcon data-icon="inline-start" className="size-4" aria-hidden="true" />
          近 30 天
        </Button>
        <Button variant="outline" size="sm">
          <DownloadIcon data-icon="inline-start" className="size-4" aria-hidden="true" />
          导出报表
        </Button>
        <Button size="sm">
          <PlusIcon data-icon="inline-start" className="size-4" aria-hidden="true" />
          新增物料
        </Button>
      </div>
    </header>
  )
}