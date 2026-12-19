"use client"

import { Fragment } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar"

import { isActiveHref, NAV_GROUPS } from "@/components/app-shell/data"

// 导航形态取自 Margin 那套外壳（components/app-shell/nav-main.tsx）：
// 四组，每组一个可见的分组标题，组内是平铺的叶子项 —— 没有二级、没有折叠，
// 点到即跳。这同时消掉了两种毛病：
// · 可展开项被 DropdownMenuTrigger 覆写 data-slot，导致同一栏里图标一灰三黑；
// · 父项的「是否当前页」既没数据也没计算，全栏没有高亮锚点。
// 现在每一项都是 <a> + data-slot=sidebar-menu-button，模板那套淡化/高亮全都命中，
// 判活统一走 isActiveHref（精确匹配 + 子路径前缀）。
//
// 折叠成图标栏时：分组标题让位，组与组之间改由一条短分隔线区分（RailSeparator），
// 每个图标靠 tooltip 显示标题 —— 都是 Margin 原本的处理。
//
// 分隔线的盒子展开态是 0 高、透明，收到图标栏时才是 17px（8 + 线 + 8），
// 与分组标题的 200ms linear 同步，保证切换过程中图标不跳。
function RailSeparator() {
  return (
    <div className="ml-3 flex h-0 w-6 shrink-0 items-center overflow-hidden opacity-0 transition-[height,opacity] duration-200 ease-linear group-data-[collapsible=icon]:h-4.25 group-data-[collapsible=icon]:opacity-100">
      <SidebarSeparator className="mx-0" />
    </div>
  )
}

export function NavMain() {
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()

  return NAV_GROUPS.map((group, index) => (
    <Fragment key={group.label}>
      {index > 0 && <RailSeparator />}
      <SidebarGroup className="transition-[padding] duration-200 ease-linear group-data-[collapsible=icon]:py-0">
        {/* 分组标题：展开态是 24px 的小标题，收起时高度收到 0 而不是靠负 margin 藏,
            免得留一个看不见的 32px 盒子盖住上面那个图标、吃掉它的点击。 */}
        <SidebarGroupLabel className="overflow-hidden whitespace-nowrap transition-[height,opacity] group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:mt-0 group-data-[collapsible=icon]:h-0">
          {group.label}
        </SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            {group.items.map((item) => {
              const active = isActiveHref(pathname, item.href)

              return (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    tooltip={item.title}
                    isActive={active}
                    aria-current={active ? "page" : undefined}
                    render={<Link href={item.href} />}
                    onClick={() => {
                      if (isMobile) setOpenMobile(false)
                    }}
                  >
                    <item.icon aria-hidden="true" />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </Fragment>
  ))
}
