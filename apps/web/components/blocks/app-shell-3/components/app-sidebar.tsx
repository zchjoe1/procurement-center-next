import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarTrigger,
} from "@/components/ui/sidebar"

import { Logo } from "@/components/app-shell/logo"
import { NavMain } from "./nav-main"
import { NavUser } from "@/components/app-shell/nav-user"
import { NotificationsPopover } from "./notifications-popover"
import { SearchForm } from "./search-form"

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon" variant="inset">
      {/* Header */}
      <SidebarHeader className="flex flex-row items-center justify-between in-data-[state=collapsed]:flex-col in-data-[state=collapsed]:items-start in-data-[state=collapsed]:justify-center">
        <div className="inline-flex min-h-10 items-center gap-2 px-0.5 transition-all duration-200 ease-linear">
          <Logo />
          <span className="text-sm font-medium in-data-[state=collapsed]:hidden">
            物资采购中心
          </span>
        </div>

        <div className="inline-flex items-center gap-0.5 in-data-[state=collapsed]:flex-col">
          <NotificationsPopover />
          {/* size 必须显式传 icon-lg：SidebarTrigger 自带 icon-sm（24 盒 / 12 图标），
              比折叠态导航项（32 / 16）小一号、轴心也左偏 4px，这里对齐成同一档。 */}
          <SidebarTrigger
            size="icon-lg"
            className="opacity-60 hover:opacity-100 [&_svg]:transition-transform [&_svg]:duration-200 in-data-[state=collapsed]:[&_svg]:rotate-180"
          />
        </div>
      </SidebarHeader>

      {/* Sidebar */}
      <SidebarContent>
        <div className="py-2 pt-2">
          <SearchForm />
        </div>

        <NavMain />
      </SidebarContent>

      {/* Footer */}
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  )
}