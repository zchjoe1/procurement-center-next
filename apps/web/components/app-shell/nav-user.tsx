"use client"

import { Fragment, useState } from "react"
import {
  ChevronsUpDownIcon,
  KeyRoundIcon,
  LogOutIcon,
  PaletteIcon,
} from "lucide-react"

import { ThemeToggle } from "@/components/theme-toggle"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import {
  ACCOUNT_SUMMARY,
  PROFILE_DIALOG_TABS,
  type ProfileDialogTab,
} from "@/features/account/components/data"
import { ChangePasswordDialog } from "@/features/account/components/change-password-dialog"
import { UserProfileDialog } from "@/features/account/components/user-profile-dialog"
import { SignOutDialog } from "@/features/auth/components/sign-out-dialog"

// The account menu in the sidebar footer, from App Shell 17. Its theme row
// reuses the base's ThemeToggle, the same three-way control the block shipped
// a copy of. The avatar is the block's; its green presence dot was dropped
// 2026-12-19 to match Signal's sidebar user entry (square avatar, no dot). The up-down
// chevron at the trigger's end is App Shell 7's, with its classes: it marks
// the row as a menu, and hides on the icon rail with the name.
//
// The account items above the theme row are ReUI Dialog 10's tabs, read from
// its data: each opens the account settings dialog on its own tab. They are
// split the way the settings are: Mira's own (Account), then the company's
// (Workspace), each under a label. The header names her role and workspace,
// and Billing carries the plan, all from the dialog's data, so the menu reads
// what the dialog opens on. The trigger below keeps the email.
//
// The menu's type is the sidebar's, as every ReUI template sets its account
// menu: `data-account-menu` makes text-xs 13px here (globals.css), the size
// of the sidebar's items, labels and email, and the name is 14px semibold,
// as on the account row. The plan badge is the default one, so it follows
// text-xs; the small one was a fixed 10px.
//
// 采购中心不展示模板账号照片，侧栏统一用姓名缩写，避免把演示头像带进业务页。

/** 采购中心只改侧栏可见账号，不动模板共享的 USER 数据（其它页面仍按原契约取数）。 */
export const DISPLAY_USER = {
  name: "管理员",
  subtitle: "采购中心管理员",
  initials: "GL",
} as const

const ACCOUNT_MENU_GROUPS: { label: string; tabs: ProfileDialogTab[] }[] = [
  { label: "账户", tabs: ["profile", "preferences"] },
]

/** 菜单只换中文显示名，底层 tab value 不变，对话框仍可按原 key 打开。 */
const TAB_LABEL: Record<ProfileDialogTab, string> = {
  profile: "个人资料",
  preferences: "偏好设置",
}

/** A group's tabs, in the dialog's own order. */
function tabsOf(values: ProfileDialogTab[]) {
  return PROFILE_DIALOG_TABS.filter((tab) => values.includes(tab.value))
}

function UserMenuHeader() {
  return (
    <DropdownMenuLabel className="flex items-center gap-2.5 py-2">
      <Avatar className="size-8">
        <AvatarFallback>{DISPLAY_USER.initials}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col">
        <span className="text-sm font-semibold text-foreground">
          {DISPLAY_USER.name}
        </span>
        <span className="truncate text-xs font-normal text-muted-foreground">
          {ACCOUNT_SUMMARY.workspace}
        </span>
      </div>
    </DropdownMenuLabel>
  )
}

function UserMenuContent({
  onOpenSettings,
  onOpenChangePassword,
  onSignOut,
}: {
  onOpenSettings: (tab: ProfileDialogTab) => void
  onOpenChangePassword: () => void
  onSignOut: () => void
}) {
  const { isMobile } = useSidebar()

  return (
    <DropdownMenuContent
      side={isMobile ? "top" : "right"}
      align="end"
      sideOffset={8}
      className="w-60"
      data-account-menu=""
    >
      <DropdownMenuGroup>
        <UserMenuHeader />
      </DropdownMenuGroup>
      {ACCOUNT_MENU_GROUPS.map((group) => (
        <Fragment key={group.label}>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
            {tabsOf(group.tabs).map((tab) => (
              <DropdownMenuItem
                key={tab.value}
                onClick={() => onOpenSettings(tab.value)}
              >
                {tab.icon}
                {TAB_LABEL[tab.value]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </Fragment>
      ))}
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        {/* The toggle sets a value in place, so the menu outlives the click. */}
        <DropdownMenuItem
          closeOnClick={false}
          className="cursor-default focus:bg-transparent!"
        >
          <PaletteIcon aria-hidden="true" />
          主题
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem onClick={onOpenChangePassword}>
          <KeyRoundIcon aria-hidden="true" />
          修改密码
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem onClick={onSignOut}>
          <LogOutIcon aria-hidden="true" />
          退出登录
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </DropdownMenuContent>
  )
}

export function NavUser() {
  const [signOutOpen, setSignOutOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<ProfileDialogTab>("profile")

  const openSettings = (tab: ProfileDialogTab) => {
    setSettingsTab(tab)
    setSettingsOpen(true)
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            className="h-auto shrink-0 p-1.5 text-sm"
            render={<SidebarMenuButton size="lg" aria-label="Open user menu" />}
          >
            <Avatar className="size-7 transition-[margin] duration-300 ease-in-out in-data-[state=collapsed]:mx-0.5!">
              <AvatarFallback className="text-xs">
                {DISPLAY_USER.initials}
              </AvatarFallback>
            </Avatar>
            <div className="grid min-w-0 flex-1 text-left leading-tight">
              <span className="truncate text-sm font-semibold">
                {DISPLAY_USER.name}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {DISPLAY_USER.subtitle}
              </span>
            </div>
            <ChevronsUpDownIcon
              className="ml-auto size-4 opacity-50 group-data-[collapsible=icon]:hidden"
              aria-hidden="true"
            />
          </DropdownMenuTrigger>

          <UserMenuContent
            onOpenSettings={openSettings}
            onOpenChangePassword={() => setPasswordOpen(true)}
            onSignOut={() => setSignOutOpen(true)}
          />
        </DropdownMenu>
        {/* Beside the menu, not in it: the menu closes as a dialog opens. */}
        <UserProfileDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          activeTab={settingsTab}
          onActiveTabChange={setSettingsTab}
        />
        <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
        <SignOutDialog open={signOutOpen} onOpenChange={setSignOutOpen} />
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
