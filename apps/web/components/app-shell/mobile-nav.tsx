"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ChevronsUpDownIcon, Menu, SearchIcon, X } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"

import { ThemeToggle } from "@/components/theme-toggle"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { ChangePasswordDialog } from "@/features/account/components/change-password-dialog"
import { type ProfileDialogTab } from "@/features/account/components/data"
import { UserProfileDialog } from "@/features/account/components/user-profile-dialog"
import { SignOutDialog } from "@/features/auth/components/sign-out-dialog"
import { SPRING_PANEL } from "@/lib/motion"

import { cn } from "cn"

import { isActiveHref, NAV_GROUPS } from "./data"
import { displayUser, UserMenuContent, type ShellUser } from "./nav-user"
import { NotificationsMenu } from "./notifications-menu"
import type { Notification } from "./notifications-data"
import { useSearchResults, type SearchGroup, type SearchItem } from "./search-menu"

const PANEL_ID = "app-mobile-navigation"

function groupsFor(role?: string | null) {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.adminOnly || role === "admin"),
  })).filter((group) => group.items.length > 0)
}

/** 菜单内搜索结果：与全局搜索同一份 /api/search 数据，就地展示不弹窗。 */
function InlineSearchResults({
  query,
  groups,
  loading,
  error,
  onSelect,
}: {
  query: string
  groups: SearchGroup[]
  loading: boolean
  error: string
  onSelect: (item: SearchItem) => void
}) {
  const keyword = query.trim()
  const hasResults = groups.some((group) => group.items.length > 0)
  if (!keyword) {
    return (
      <p className="px-3 py-6 text-center text-xs text-muted-foreground">
        输入关键词搜索页面、供应商、库存物料、标准、合同发票、检测批次…
      </p>
    )
  }
  if (loading && !hasResults) {
    return (
      <p
        className="px-3 py-6 text-center text-xs text-muted-foreground"
        aria-live="polite"
      >
        搜索中…
      </p>
    )
  }
  if (error) {
    return (
      <p className="px-3 py-6 text-center text-xs text-destructive" role="alert">
        {error}
      </p>
    )
  }
  if (!hasResults) {
    return (
      <p className="px-3 py-6 text-center text-xs text-muted-foreground">
        没有找到与「{keyword}」相关的结果
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      {groups
        .filter((group) => group.items.length > 0)
        .map((group) => (
          <section
            key={group.key}
            className="border-t border-border pt-3 first:border-t-0 first:pt-0"
          >
            <p className="px-3 pb-2 text-xs font-medium text-muted-foreground">
              {group.label}
            </p>
            <div className="grid gap-1">
              {group.items.map((item) => (
                <Button
                  key={item.id}
                  variant="ghost"
                  type="button"
                  onClick={() => onSelect(item)}
                  className="flex h-auto min-w-0 shrink flex-col items-start justify-start gap-0.5 rounded-lg border-0 bg-transparent px-3 py-2 text-left font-normal whitespace-normal transition-colors hover:bg-muted focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-ring active:not-aria-[haspopup]:translate-y-0"
                >
                  <span className="text-foreground text-sm leading-5">
                    {item.title}
                  </span>
                  {item.subtitle ? (
                    <span className="text-muted-foreground line-clamp-1 text-xs leading-4">
                      {item.subtitle}
                    </span>
                  ) : null}
                </Button>
              ))}
            </div>
          </section>
        ))}
    </div>
  )
}

export function MobileNav({
  role = null,
  user = null,
  notifications,
  notifNow,
}: {
  role?: string | null
  user?: ShellUser | null
  notifications?: Notification[]
  notifNow?: number
}) {
  const pathname = usePathname()
  const router = useRouter()
  const reduce = useReducedMotion()
  const [open, setOpen] = useState(false)
  // 手机端菜单内搜索：点输入框就地展开，不收起菜单、不弹 CommandDialog。
  const [searchActive, setSearchActive] = useState(false)
  const search = useSearchResults(open && searchActive)
  const [signOutOpen, setSignOutOpen] = useState(false)
  // 手机底栏账号菜单：复用桌面的 UserProfileDialog / ChangePasswordDialog（工号绑定、改密都在这里）。
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<ProfileDialogTab>("profile")
  const [passwordOpen, setPasswordOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const groups = groupsFor(role)
  const view = displayUser(user)

  // 关闭菜单时同步重置搜索态，避免在 effect 内 setState 触发级联渲染。
  function closeMenu() {
    setOpen(false)
    setSearchActive(false)
  }

  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeMenu()
        buttonRef.current?.focus()
      }
    }
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node
      if (panelRef.current?.contains(target)) return
      if (buttonRef.current?.contains(target)) return
      // 通知弹层挂在 body 上（portal），点它不算点面板外，否则面板会跟着被关掉。
      const el = event.target as Element | null
      if (el?.closest?.('[data-slot="popover-content"]')) return
      closeMenu()
    }
    function onResize() {
      if (window.matchMedia("(min-width: 768px)").matches) closeMenu()
    }
    document.addEventListener("keydown", onKeyDown)
    document.addEventListener("pointerdown", onPointerDown)
    window.addEventListener("resize", onResize)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      document.removeEventListener("pointerdown", onPointerDown)
      window.removeEventListener("resize", onResize)
    }
  }, [open])

  return (
    <>
      <Button
        ref={buttonRef}
        type="button"
        variant="ghost"
        size="icon"
        data-mobile-nav-toggle=""
        aria-label={open ? "关闭导航" : "打开导航"}
        aria-expanded={open}
        aria-controls={PANEL_ID}
        onClick={() => {
          setOpen((value) => !value)
          setSearchActive(false)
        }}
        className="size-9 rounded-full p-0 text-foreground hover:bg-muted md:hidden"
      >
        {open ? (
          <X className="size-4" aria-hidden="true" />
        ) : (
          <Menu className="size-4" aria-hidden="true" />
        )}
      </Button>

      <motion.nav
        ref={panelRef}
        id={PANEL_ID}
        aria-label="主导航"
        aria-hidden={!open}
        inert={!open}
        initial={false}
        animate={open ? "open" : "closed"}
        variants={{
          open: {
            opacity: 1,
            y: 0,
            scale: 1,
            pointerEvents: "auto",
            transition: reduce ? { duration: 0 } : SPRING_PANEL,
          },
          closed: {
            opacity: 0,
            y: -8,
            scale: 0.98,
            pointerEvents: "none",
            transition: reduce
              ? { duration: 0 }
              : { duration: 0.12, ease: [0.4, 0, 1, 1] },
          },
        }}
        className="absolute inset-x-3 top-full z-50 mt-2 flex max-h-[calc(100dvh-5rem)] origin-top flex-col overflow-hidden rounded-xl border border-border bg-background p-2 md:hidden"
      >
        {/* 手机端搜索/消息入口：点搜索就地展开输入框，不收起菜单、不弹窗；
            铃铛打开现有通知弹层（popover 在 body 上，pointerdown 判定已放行）。 */}
        <div className="mb-3 flex shrink-0 items-center gap-2 border-b border-border px-1 pb-3">
          {searchActive ? (
            <InputGroup className="h-11 flex-1">
              <InputGroupAddon align="inline-start">
                <SearchIcon
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              </InputGroupAddon>
              <InputGroupInput
                autoFocus
                value={search.query}
                onChange={(event) => search.setQuery(event.target.value)}
                placeholder="输入关键词搜索…"
                aria-label="全局搜索"
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  type="button"
                  aria-label="关闭搜索"
                  size="icon-xs"
                  onClick={() => {
                    search.clear()
                    setSearchActive(false)
                  }}
                >
                  <X aria-hidden="true" />
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          ) : (
            <Button
              type="button"
              variant="outline"
              aria-label="打开全局搜索"
              onClick={() => setSearchActive(true)}
              className="h-11 flex-1 justify-start gap-2 px-3 text-sm font-normal text-muted-foreground"
            >
              <SearchIcon className="size-4" aria-hidden="true" />
              搜索物料、供应商、单据…
            </Button>
          )}
          <NotificationsMenu
            variant="panel"
            notifications={notifications}
            nowMs={notifNow}
            onNavigate={() => closeMenu()}
          />
        </div>
        {/* 390×667 小屏：只有列表区滚动，底部账号/退出常驻，不再被切半。 */}
        <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto">
          {searchActive ? (
            <InlineSearchResults
              query={search.query}
              groups={search.groups}
              loading={search.loading}
              error={search.error}
              onSelect={(item) => {
                closeMenu()
                router.push(item.href)
              }}
            />
          ) : (
            groups.map((group) => {
            const headingId = `mobile-nav-${group.label}`
            return (
              <section
                key={group.label}
                aria-labelledby={headingId}
                className="border-t border-border pt-3 first:border-t-0 first:pt-0"
              >
                <p
                  id={headingId}
                  className="px-3 pb-2 text-xs font-medium text-muted-foreground"
                >
                  {group.label}
                </p>
                <div className="grid grid-cols-2 gap-1">
                  {group.items.map((item) => {
                    const active = isActiveHref(pathname, item.href)
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        onClick={() => closeMenu()}
                        className={cn(
                          "flex h-10 min-w-0 items-center gap-2.5 truncate rounded-lg px-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring",
                          active && "bg-muted"
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground [&_svg]:size-3.5",
                            active
                              ? "bg-foreground/15 text-foreground"
                              : "bg-foreground/[0.06]"
                          )}
                        >
                          <item.icon aria-hidden="true" />
                        </span>
                        <span className="truncate">{item.title}</span>
                      </Link>
                    )
                  })}
                </div>
              </section>
            )
            })
          )}
        </div>
        <div className="mt-3 flex shrink-0 items-center justify-between gap-2 border-t border-border px-3 pt-3 pb-1">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  aria-label="打开账号菜单"
                  className="focus-visible:ring-ring hover:bg-muted data-popup-open:bg-muted flex h-11 min-w-0 cursor-pointer items-center gap-2.5 rounded-lg px-1.5 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none"
                />
              }
            >
              <Avatar className="size-8 shrink-0">
                <AvatarFallback className="text-xs">
                  {view.initials}
                </AvatarFallback>
              </Avatar>
              <span className="truncate text-sm font-semibold text-foreground">
                {view.name}
              </span>
              <ChevronsUpDownIcon
                className="text-muted-foreground size-4 shrink-0"
                aria-hidden="true"
              />
            </DropdownMenuTrigger>
            <UserMenuContent
              user={user}
              side="top"
              align="start"
              hideThemeAndSignOut
              onOpenSettings={(tab) => {
                closeMenu()
                setSettingsTab(tab)
                setSettingsOpen(true)
              }}
              onOpenChangePassword={() => {
                closeMenu()
                setPasswordOpen(true)
              }}
              onSignOut={() => {
                closeMenu()
                setSignOutOpen(true)
              }}
            />
          </DropdownMenu>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle size="panel" />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-full px-5"
              onClick={() => setSignOutOpen(true)}
            >
              退出
            </Button>
          </div>
        </div>
      </motion.nav>
      <UserProfileDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        activeTab={settingsTab}
        onActiveTabChange={setSettingsTab}
      />
      <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
      <SignOutDialog open={signOutOpen} onOpenChange={setSignOutOpen} />
    </>
  )
}
