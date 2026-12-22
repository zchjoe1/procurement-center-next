"use client"

import { useState } from "react"
import { DatabaseBackupIcon, PlugZapIcon, TimerIcon } from "lucide-react"
import { cn } from "cn"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useIsMobile } from "@/hooks/use-mobile"

import { BackupFrame } from "./backup-frame"
import { ChannelsFrame } from "./channels-frame"
import { SchedulerFrame } from "./scheduler-frame"

/**
 * 系统设置页签：照 Signal `/settings` 的竖向 tab 栏（桌面左侧 w-40，
 * 手机顶部横滑），右侧是各板块的 Frame 卡片。默认打开「后台调度」。
 */
const SETTINGS_TABS = [
  {
    value: "scheduler",
    label: "后台调度",
    icon: <TimerIcon aria-hidden="true" />,
  },
  {
    value: "channels",
    label: "外部通道",
    icon: <PlugZapIcon aria-hidden="true" />,
  },
  {
    value: "backup",
    label: "数据备份",
    icon: <DatabaseBackupIcon aria-hidden="true" />,
  },
] as const

type SettingsTabValue = (typeof SETTINGS_TABS)[number]["value"]

export function ControlsTabs() {
  const [value, setValue] = useState<SettingsTabValue>("scheduler")
  const isMobile = useIsMobile()

  return (
    <Tabs
      value={value}
      onValueChange={(next) => setValue(next as SettingsTabValue)}
      orientation={isMobile ? "horizontal" : "vertical"}
      // 服务端分不出手机，先按桌面竖排（手机首屏隐藏，水合后切横排），
      // 与 Signal settings 的处理一致，避免页面跳动。
      className={cn("w-full gap-4", !isMobile && "max-md:invisible")}
    >
      <div className={cn("min-w-0", isMobile ? "w-full" : "w-40 shrink-0")}>
        {isMobile ? (
          <div className="-mx-1 overflow-x-auto px-1 pb-1">
            <TabsList className="h-auto w-max min-w-max justify-start gap-1 bg-transparent p-0 group-data-horizontal/tabs:h-auto">
              {SETTINGS_TABS.map((tab) => (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  className={cn(
                    "w-full justify-start gap-3 px-3 py-1.5 shadow-none",
                    value === tab.value ? "bg-muted!" : "bg-transparent"
                  )}
                >
                  {tab.icon}
                  <span className="truncate">{tab.label}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        ) : (
          <TabsList className="h-auto w-full flex-col items-stretch gap-1 bg-transparent p-0">
            {SETTINGS_TABS.map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className={cn(
                  "w-full justify-start gap-3 px-3 py-1.5 shadow-none group-data-vertical/tabs:py-1.5",
                  value === tab.value ? "bg-muted!" : "bg-transparent"
                )}
              >
                {tab.icon}
                <span className="truncate">{tab.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <TabsContent value="scheduler" className="mt-0">
          <SchedulerFrame />
        </TabsContent>
        <TabsContent value="channels" className="mt-0">
          <ChannelsFrame />
        </TabsContent>
        <TabsContent value="backup" className="mt-0">
          <BackupFrame />
        </TabsContent>
      </div>
    </Tabs>
  )
}
