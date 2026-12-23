"use client"

import { usePathname, useRouter } from "next/navigation"

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

const TABS = [
  { value: "profile", label: "供应商档案", href: "/ledger/suppliers" },
  { value: "cert", label: "资质管理", href: "/ledger/suppliers/cert" },
  { value: "map", label: "供应商地图", href: "/ledger/suppliers/map" },
  { value: "visits", label: "考察报告", href: "/ledger/suppliers/visits" },
] as const

/** 手机下拉曾用的 2 字短名，现用作顶栏内联页签文案。 */
const SHORT: Record<(typeof TABS)[number]["value"], string> = {
  profile: "档案",
  cert: "资质",
  map: "地图",
  visits: "考察",
}

function activeSupplierTab(pathname: string) {
  return (
    TABS.find(
      (tab) => tab.href !== TABS[0].href && pathname.startsWith(tab.href)
    )?.value ?? "profile"
  )
}

/**
 * 供应商管理的页签。照报表中心 ReportsTabs 的方案：灰轨胶囊款（Tabs 的
 * default 变体，bg-muted 轨道 + 选中白底），放在 sticky 面包屑栏正中间，
 * 点击走子路由，侧边栏「供应商管理」(href=/ledger/suppliers) 前缀高亮有效。
 */
export function SupplierTabs() {
  const pathname = usePathname()
  const router = useRouter()
  const active = activeSupplierTab(pathname)

  return (
    <Tabs value={active}>
      {/* 桌面绝对居中：不要 max-w-full / overflow-x-auto —— 宽度被父级 shrink-to-fit 夹住时哪怕溢出 1px 也会在 Windows 下画出一条横向滚动条（tab 下方多一条东西）。 */}
      <TabsList className="w-max flex-nowrap justify-start overflow-visible whitespace-nowrap">
        {TABS.map((tab) => (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className="shrink-0 px-3 text-sm whitespace-nowrap sm:px-4"
            onClick={() => router.push(tab.href)}
          >
            {tab.value === "visits" ? (
              <>
                <span className="sm:hidden">考察</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </>
            ) : (
              tab.label
            )}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

/**
 * 手机端（< md）：页签与图形 Logo 同排放在顶栏里，替代品牌文字。
 * 统一用 2 字短名 + 紧凑内边距，390 / 360 宽都能放下，且保持单行。
 */
export function SupplierTabsInline() {
  const pathname = usePathname()
  const router = useRouter()
  const active = activeSupplierTab(pathname)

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
            {SHORT[tab.value]}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
