"use client"

import { usePathname, useRouter } from "next/navigation"

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "cn"

const TABS = [
  { value: "daily", label: "日报", href: "/reports/daily" },
  { value: "weekly", label: "周报", href: "/reports/weekly" },
  { value: "plan", label: "计划", href: "/reports/plan" },
] as const

function activeReportsTab(pathname: string) {
  return pathname.includes("/plan")
    ? "plan"
    : pathname.includes("/weekly")
      ? "weekly"
      : "daily"
}

/**
 * 报表中心的页签。按老板指定的 Mesh 白板顶部样式：灰轨胶囊款（Tabs 的
 * default 变体，bg-muted 轨道 + 选中白底），放在 sticky 面包屑栏下方。
 * 点击走子路由，侧边栏「报表中心」(href=/reports) 的前缀高亮有效。
 */
export function ReportsTabs() {
  const pathname = usePathname()
  const router = useRouter()
  const active = activeReportsTab(pathname)

  return (
    <Tabs value={active}>
      <TabsList className={cn("max-w-full")}>
        {TABS.map((tab) => (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className="min-w-16 px-4 text-sm"
            onClick={() => router.push(tab.href)}
          >
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

/**
 * 手机端（< md）：页签与图形 Logo 同排放在顶栏里，替代品牌文字。
 * 用 2 字短名 + 紧凑内边距，390 / 360 宽都能放下，且保持单行。
 */
export function ReportsTabsInline() {
  const pathname = usePathname()
  const router = useRouter()
  const active = activeReportsTab(pathname)

  return (
    <Tabs value={active}>
      <TabsList variant="line" className="h-8 w-fit max-w-full justify-start gap-4 p-0">
        {TABS.map((tab) => (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className="px-0 text-sm after:bottom-0"
            onClick={() => router.push(tab.href)}
          >
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
