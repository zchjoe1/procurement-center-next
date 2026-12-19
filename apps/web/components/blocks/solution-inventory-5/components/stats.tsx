"use client"

import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import { formatNumber, stats } from "./data"
import { MoreHorizontalIcon, BarChart3Icon, TriangleAlertIcon, DownloadIcon, Pin, Trash2Icon, ArrowUpIcon, ArrowDownIcon } from "lucide-react"

export function Stats() {
  return (
    <div className="grid grid-cols-1 items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {stats.map((stat, index) => (
        <Frame key={index} dense className="h-full">
          <FrameHeader className="flex-row items-center justify-between gap-3">
            <FrameTitle className="text-muted-foreground text-sm font-medium capitalize">
              {stat.title}
            </FrameTitle>
            <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="-me-1.5"
                    />
                  }
                >
                  <MoreHorizontalIcon aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="bottom" className="w-48">
                  <DropdownMenuGroup>
                    <DropdownMenuItem>
                      <BarChart3Icon aria-hidden="true" />
                      查看报表
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                      <TriangleAlertIcon aria-hidden="true" />
                      添加预警
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                      <DownloadIcon aria-hidden="true" />
                      导出 CSV
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                      <Pin aria-hidden="true" />
                      固定到工作台
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive">
                      <Trash2Icon aria-hidden="true" />
                      移除
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
          </FrameHeader>
          <FramePanel className="flex flex-1 flex-col gap-2.5">
            <div className="flex items-center gap-2.5">
              <span className="text-foreground text-2xl font-medium tracking-tight">
                {stat.format
                  ? stat.format(stat.value)
                  : stat.prefix + formatNumber(stat.value) + stat.suffix}
              </span>
              <Badge
                variant={
                  stat.positive ? "success-light" : "destructive-light"
                }
              >
                {stat.delta > 0 ? (
                  <ArrowUpIcon aria-hidden="true" />
                ) : (
                  <ArrowDownIcon aria-hidden="true" />
                )}
                {Math.abs(stat.delta)}%
              </Badge>
            </div>
            <Separator />
            <div className="text-muted-foreground text-xs">
              较上月：{" "}
              <span className="text-foreground font-medium">
                {stat.lastFormat
                  ? stat.lastFormat(stat.lastMonth)
                  : stat.prefix + formatNumber(stat.lastMonth) + stat.suffix}
              </span>
            </div>
          </FramePanel>
        </Frame>
      ))}
    </div>
  )
}