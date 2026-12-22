"use client"

import { useEffect, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import {
  MessageSquareIcon,
  PaperclipIcon,
  UserPlusIcon,
  CreditCardIcon,
  ShieldAlertIcon,
  SparklesIcon,
  RocketIcon,
  ActivityIcon,
  AlertCircleIcon,
  CircleCheckIcon,
  LinkIcon,
  StarIcon,
  ThumbsUpIcon,
  UsersIcon,
  SmileIcon,
  CalendarIcon,
  DownloadIcon,
  CheckCheckIcon,
  BellIcon,
  CheckIcon,
  XIcon,
  CircleAlertIcon,
} from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"
import { toast } from "sonner"

import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarImage,
} from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Progress } from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  groupOf,
  NOTIFICATIONS,
  NOW,
  timeOf,
  type Notification,
  type NotificationAction,
  type NotificationGroup,
  type NotificationGroupMember,
  type NotificationSettlement,
  type NotificationType,
  type NotificationVariant,
} from "./notifications-data"
import { requestOpen } from "./open-requests"

// The header's notifications, from ReUI App Shell 12 as the block ships it: a
// bell with an unread dot opening a popover of the feed, the unread count,
// Mark all as read, and View All Notifications. The block's buttons did
// nothing; here they work (2026-11-16, the developer's request). A
// notification is read once opened or acted on; one that names a page goes
// there, and opens its record when it names one (open-requests.ts); Approve,
// Join, Accept and Decline settle it, with Undo; a shared file downloads.
// The state lives as long as the shell, so it holds across pages until the
// page reloads, as every page's demo state does.
const NOTIFICATION_ICONS: Record<NotificationType, ReactNode> = {
  mention: <MessageSquareIcon aria-hidden="true" />,
  comment: <MessageSquareIcon aria-hidden="true" />,
  share: <PaperclipIcon aria-hidden="true" />,
  invite: <UserPlusIcon aria-hidden="true" />,
  billing: <CreditCardIcon aria-hidden="true" />,
  security: <ShieldAlertIcon aria-hidden="true" />,
  feature: <SparklesIcon aria-hidden="true" />,
  deployment: <RocketIcon aria-hidden="true" />,
  usage: <ActivityIcon aria-hidden="true" />,
  system: <AlertCircleIcon aria-hidden="true" />,
  task: <CircleCheckIcon aria-hidden="true" />,
  approval: <CircleCheckIcon aria-hidden="true" />,
  integration: <LinkIcon aria-hidden="true" />,
  achievement: <StarIcon aria-hidden="true" />,
  feedback: <ThumbsUpIcon aria-hidden="true" />,
  team_join: <UsersIcon aria-hidden="true" />,
  reaction: <SmileIcon aria-hidden="true" />,
  review: <StarIcon aria-hidden="true" />,
  event: <CalendarIcon aria-hidden="true" />,
}

// The feed mounts each time it opens, and Base UI shows an avatar's initials
// until its photo has loaded, cached or not: every open flashed them. They
// wait, as the account menu's do (nav-user.tsx), and show only if a photo is
// slow or fails.
const FALLBACK_DELAY = 600

const VARIANT_COLORS: Record<NotificationVariant, string> = {
  info: "text-info",
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
}

function NotifAvatarGroup({ members }: { members: NotificationGroupMember[] }) {
  return (
    <AvatarGroup className="mt-1.5 -space-x-1">
      {members.map((member) => (
        <Avatar
          key={member.src}
          size="sm"
          className="size-5 data-[size=sm]:size-5"
        >
          <AvatarImage src={member.src} alt={member.fallback} />
          <AvatarFallback delay={FALLBACK_DELAY}>
            {member.fallback}
          </AvatarFallback>
        </Avatar>
      ))}
    </AvatarGroup>
  )
}

function MetaBadge({
  label,
  value,
  color,
}: {
  label: string
  value: string
  color?: string
}) {
  return (
    <span className="inline-flex h-5 shrink-0 items-center overflow-hidden rounded-full border border-border/60 text-xs font-medium">
      <span className="flex h-full items-center border-r border-border/50 bg-muted/60 px-1.5 leading-none text-muted-foreground">
        {label}
      </span>
      <span
        className={cn(
          "flex h-full items-center px-1.5 leading-none",
          color || "text-foreground"
        )}
      >
        {value}
      </span>
    </span>
  )
}

function MiniProgress({
  value,
  variant = "default",
}: {
  value: number
  variant?: "default" | "success"
}) {
  const indicatorColor =
    variant === "success"
      ? "**:data-[slot=progress-indicator]:bg-success"
      : value >= 80
        ? "**:data-[slot=progress-indicator]:bg-warning"
        : "**:data-[slot=progress-indicator]:bg-primary"

  return (
    <div className="relative mt-1.5 h-1 overflow-hidden rounded-full bg-muted/55">
      <div
        className="pointer-events-none absolute inset-0 text-muted-foreground opacity-20"
        aria-hidden="true"
        style={{
          backgroundImage:
            "repeating-linear-gradient(-45deg, currentColor 0, currentColor 1px, transparent 0, transparent 4px)",
        }}
      />
      <Progress
        value={value}
        className={cn(
          "absolute inset-0 gap-0",
          "**:data-[slot=progress-track]:h-full **:data-[slot=progress-track]:bg-transparent",
          "**:data-[slot=progress-indicator]:h-full",
          indicatorColor
        )}
      />
    </div>
  )
}

/** A notification's state in the feed: unread, and how it was settled
 *  (with whether it was unread before, for Undo). */
type ItemState = {
  unread: boolean
  outcome: NotificationSettlement | null
  wasUnread?: boolean
}

type Feed = Record<string, ItemState>

/** What the items can ask of the feed. */
type FeedActions = {
  /** Reads it and, where it names a page, goes there. */
  follow: (notification: Notification) => void
  settle: (notification: Notification, action: NotificationAction) => void
  /** Puts a settled notification back as it was before. */
  unsettle: (notification: Notification) => void
  download: (notification: Notification) => void
}

const initialFeed = (items: Notification[]): Feed =>
  Object.fromEntries(
    items.map((notification) => [
      notification.id,
      { unread: Boolean(notification.unread), outcome: null },
    ])
  )

/** 把已读/恢复未读写回服务端（静默失败，不打断交互）。 */
function persistRead(ids: string[], unread = false) {
  if (ids.length === 0) return
  void fetch("/api/notifications/read", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids, unread }),
  }).catch(() => {})
}

const FALLBACK_STATE: ItemState = { unread: false, outcome: null }

const TOAST_SUCCESS_ICON = (
  <CircleCheckIcon className="size-4 text-success" aria-hidden="true" />
)
const TOAST_ERROR_ICON = (
  <CircleAlertIcon className="size-4 text-destructive" aria-hidden="true" />
)
const UNDO_MS = 8000

/** Where the buttons were: what pressing one settled, at the row's height,
 *  and Undo beside it. In place rather than in a toast: the feed is still
 *  open, and on a phone a toast covers its header. */
function Outcome({
  settlement,
  onUndo,
}: {
  settlement: NotificationSettlement
  onUndo: () => void
}) {
  return (
    <div className="flex items-center gap-1.5 py-1">
      <span
        className={cn(
          "flex h-5 items-center gap-1 text-xs [&_svg]:size-3.5",
          settlement.tone === "success"
            ? "text-success"
            : "text-muted-foreground"
        )}
      >
        {settlement.tone === "success" ? (
          <CheckIcon aria-hidden="true" />
        ) : (
          <XIcon aria-hidden="true" />
        )}
        {settlement.outcome}
      </span>
      <Button
        variant="link"
        size="sm"
        className="h-5 px-0 text-muted-foreground hover:text-foreground"
        onClick={onUndo}
      >
        Undo
      </Button>
    </div>
  )
}

function NotificationItem({
  notification,
  state,
  feed,
  nowMs,
}: {
  notification: Notification
  state: ItemState
  feed: FeedActions
  nowMs: number
}) {
  const {
    type,
    variant = "info",
    title,
    body,
    at,
    avatar,
    username,
    link,
    badge,
    actions,
    attachment,
    meta,
    progress,
    avatarGroup,
    eventDate,
    eventTime,
    progressVariant,
  } = notification
  const { unread, outcome } = state

  const iconColor = VARIANT_COLORS[variant]
  const hasAvatar = Boolean(avatar)
  const hasActions = Boolean(actions?.length) && outcome === null
  // Settled, its Undo takes the buttons' place: still a control inside, so
  // the item never becomes one button around another.
  const hasInteractiveChildren = Boolean(actions?.length) || Boolean(attachment)

  const content = (
    <>
      <div className="shrink-0">
        {hasAvatar ? (
          <Avatar size="sm">
            <AvatarImage src={avatar?.src} alt={avatar?.fallback} />
            <AvatarFallback delay={avatar?.src ? FALLBACK_DELAY : undefined}>
              {avatar?.fallback}
            </AvatarFallback>
          </Avatar>
        ) : (
          <div
            className={cn(
              "flex size-6 items-center justify-center [&_svg]:size-4",
              iconColor
            )}
          >
            {NOTIFICATION_ICONS[type]}
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1 flex flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs leading-snug text-foreground">
            {username && (
              <span className="font-medium text-primary">{username}</span>
            )}{" "}
            {hasAvatar ? (
              <>
                {title}{" "}
                {link && (
                  <span className="font-medium text-primary">{link}</span>
                )}
              </>
            ) : (
              <span className="font-medium">{title}</span>
            )}
            {unread && <span className="sr-only">, unread</span>}
          </p>
          {badge && (
            <Badge
              variant="outline"
              radius="full"
              className="shrink-0 tabular-nums"
            >
              {badge}
            </Badge>
          )}
        </div>

        {body && (
          <p className="line-clamp-2 text-xs text-muted-foreground">{body}</p>
        )}

        {avatarGroup && avatarGroup.length > 0 && (
          <NotifAvatarGroup members={avatarGroup} />
        )}

        {(eventDate || eventTime) && (
          <Badge
            variant="outline"
            radius="full"
            className="mt-1 h-auto gap-1.5 border-border/50 bg-muted/50 px-2 py-1 text-xs font-normal text-muted-foreground"
          >
            <CalendarIcon
              aria-hidden="true"
              className="size-3 shrink-0 opacity-60"
            />
            {eventDate && (
              <span className="font-medium text-foreground">{eventDate}</span>
            )}
            {eventTime && <span className="opacity-70">{eventTime}</span>}
          </Badge>
        )}

        {progress !== undefined && (
          <MiniProgress value={progress} variant={progressVariant} />
        )}

        {attachment && (
          <div className="flex items-center gap-1 py-1">
            <ButtonGroup>
              <Button
                variant="outline"
                size="sm"
                aria-label={`Open ${attachment.name}`}
                onClick={() => feed.follow(notification)}
              >
                <PaperclipIcon aria-hidden="true" />
                {attachment.name}
                <span className="opacity-60">({attachment.size})</span>
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label={`Download ${attachment.name}`}
                onClick={() => feed.download(notification)}
              >
                <DownloadIcon aria-hidden="true" />
              </Button>
            </ButtonGroup>
          </div>
        )}

        {hasActions && (
          <div className="flex items-center gap-1 py-1">
            {actions?.map((action) => (
              <Button
                key={action.label}
                size="sm"
                variant={action.variant === "outline" ? "outline" : "default"}
                onClick={() =>
                  action.does === "open"
                    ? feed.follow(notification)
                    : feed.settle(notification, action)
                }
              >
                {action.label}
              </Button>
            ))}
          </div>
        )}

        {outcome && (
          <Outcome
            settlement={outcome}
            onUndo={() => feed.unsettle(notification)}
          />
        )}

        <div className="flex items-center gap-2 pt-0.5">
          <p className="text-xs text-muted-foreground">
            {timeOf(at, nowMs)}
          </p>
          {meta && (
            <MetaBadge
              label={meta.label}
              value={meta.value}
              color={meta.color}
            />
          )}
        </div>
      </div>
    </>
  )

  return (
    <div className="relative">
      {unread && (
        <span
          className="pointer-events-none absolute top-3 right-3 z-10 size-1.5 rounded-full bg-primary ring-1 ring-background"
          aria-hidden="true"
        />
      )}
      {hasInteractiveChildren ? (
        <div className="flex w-full items-start gap-2 p-2 text-left">
          {content}
        </div>
      ) : (
        <Button
          variant="ghost"
          className="h-auto w-full items-start justify-start p-2 text-left whitespace-normal"
          onClick={() => feed.follow(notification)}
        >
          {content}
        </Button>
      )}
    </div>
  )
}

/** The feed, each notification apart by a hairline. */
function NotificationList({
  items,
  feedState,
  feed,
  nowMs,
}: {
  items: Notification[]
  feedState: Feed
  feed: FeedActions
  nowMs: number
}) {
  return items.map((notification, index) => (
    <div key={notification.id}>
      <NotificationItem
        notification={notification}
        state={feedState[notification.id] ?? FALLBACK_STATE}
        feed={feed}
        nowMs={nowMs}
      />
      {index < items.length - 1 && <Separator className="opacity-60" />}
    </div>
  ))
}

/** The block's header: the title, the unread count and Mark all as read. */
function FeedHeader({
  unreadCount,
  onMarkAllRead,
  title,
  close,
}: {
  unreadCount: number
  onMarkAllRead: () => void
  /** The sheet names itself with SheetTitle; the popover with a span. */
  title: ReactNode
  close?: ReactNode
}) {
  return (
    <div className="flex items-center justify-between border-b border-border/40 px-4 py-3">
      <div className="flex min-w-0 items-center gap-2">
        {title}
        {unreadCount > 0 && (
          <Badge radius="full" className="tabular-nums">
            {unreadCount}
          </Badge>
        )}
      </div>
      <div className="flex items-center gap-1">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="opacity-60 hover:opacity-100"
                  aria-label="Mark all as read"
                  disabled={unreadCount === 0}
                  onClick={onMarkAllRead}
                />
              }
            >
              <CheckCheckIcon className="size-3.5" aria-hidden="true" />
            </TooltipTrigger>
            <TooltipContent>Mark all as read</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        {close}
      </div>
    </div>
  )
}

function NotificationsPanel({
  items,
  nowMs,
  feedState,
  feed,
  unreadCount,
  onMarkAllRead,
  onViewAll,
}: {
  items: Notification[]
  nowMs: number
  feedState: Feed
  feed: FeedActions
  unreadCount: number
  onMarkAllRead: () => void
  onViewAll: () => void
}) {
  return (
    <>
      <FeedHeader
        unreadCount={unreadCount}
        onMarkAllRead={onMarkAllRead}
        title={
          <span className="truncate text-sm font-semibold">Notifications</span>
        }
      />

      <div className="relative flex max-h-full">
        {/* Margin: no visible scrollbar, and the edges fade only while there is
            more past them (scroll-area-fade-y in globals.css). */}
        <ScrollArea className="scroll-area-fade-y max-h-[320px] grow">
          <NotificationList
            items={items}
            feedState={feedState}
            feed={feed}
            nowMs={nowMs}
          />
        </ScrollArea>
      </div>

      <div className="border-t border-border/60 px-2 py-1">
        <Button
          variant="ghost"
          size="sm"
          className="w-full text-xs"
          onClick={onViewAll}
        >
          View All Notifications
        </Button>
      </div>
    </>
  )
}

/** Floats inside the viewport, as the pages' sheets do; only the list
 *  scrolls. Mira's Sheet sets a right sheet's edge, height and width under
 *  `data-[side=right]:`, so the inset is restated under the same variant. */
const SHEET_SHELL =
  "left-auto flex flex-col gap-0 overflow-hidden rounded-xl p-0 outline-none data-[side=right]:inset-y-4 data-[side=right]:right-4 data-[side=right]:h-[calc(100svh-2rem)] data-[side=right]:w-[min(28rem,calc(100vw-2rem))] data-[side=right]:sm:max-w-none"

const GROUPS: NotificationGroup[] = ["Today", "Yesterday", "Earlier"]

type SheetTab = "all" | "unread"

/** View All Notifications: the whole feed with room to read it, by day,
 *  and the unread alone on their own tab. */
function AllNotificationsSheet({
  open,
  onOpenChange,
  items,
  nowMs,
  feedState,
  feed,
  unreadCount,
  onMarkAllRead,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  items: Notification[]
  nowMs: number
  feedState: Feed
  feed: FeedActions
  unreadCount: number
  onMarkAllRead: () => void
}) {
  const [tab, setTab] = useState<SheetTab>("all")
  const shown = items.filter(
    (notification) =>
      tab === "all" || Boolean(feedState[notification.id]?.unread)
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className={SHEET_SHELL}
      >
        <FeedHeader
          unreadCount={unreadCount}
          onMarkAllRead={onMarkAllRead}
          title={
            <SheetTitle className="truncate text-sm font-semibold">
              Notifications
            </SheetTitle>
          }
          close={
            <SheetClose
              render={
                <Button variant="ghost" size="icon-xs" aria-label="Close" />
              }
            >
              <XIcon className="size-3.5" aria-hidden="true" />
            </SheetClose>
          }
        />
        <SheetDescription className="sr-only">
          Every notification, newest first.
        </SheetDescription>

        <Tabs
          value={tab}
          onValueChange={(next) => {
            if (next === "all" || next === "unread") setTab(next)
          }}
          className="shrink-0 gap-0"
        >
          <TabsList
            variant="line"
            className="h-auto w-full justify-start gap-5 border-b px-4 py-0 group-data-horizontal/tabs:h-auto"
          >
            <TabsTrigger
              value="all"
              className="h-full flex-none px-0 py-2 after:-bottom-px!"
            >
              All
            </TabsTrigger>
            <TabsTrigger
              value="unread"
              className="h-full flex-none gap-1.5 px-0 py-2 after:-bottom-px!"
            >
              Unread
              {unreadCount > 0 && (
                <Badge variant="outline" radius="full" className="tabular-nums">
                  {unreadCount}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <ScrollArea className="scroll-area-fade-y min-h-0 flex-1">
          {shown.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
              <CheckCheckIcon
                className="size-5 text-muted-foreground"
                aria-hidden="true"
              />
              <p className="text-sm font-medium">You are all caught up</p>
              <p className="text-xs text-muted-foreground">
                Nothing is unread.
              </p>
            </div>
          ) : (
            GROUPS.map((group) => {
              const groupItems = shown.filter(
                (notification) => groupOf(notification.at, nowMs) === group
              )
              if (groupItems.length === 0) return null
              return (
                <section
                  key={group}
                  aria-label={group}
                  className="border-b border-border/40 last:border-b-0"
                >
                  <h3 className="px-4 pt-3 pb-1 text-xs font-medium text-muted-foreground">
                    {group}
                  </h3>
                  <div className="px-2 pb-2">
                    <NotificationList
                      items={groupItems}
                      feedState={feedState}
                      feed={feed}
                      nowMs={nowMs}
                    />
                  </div>
                </section>
              )
            })
          )}
        </ScrollArea>
      </SheetContent>
    </Sheet>
  )
}

/** Saves text as a file; throws when the browser refuses the download. */
function saveFile(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }))
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = name
  anchor.click()
  // Revoked a tick later: revoking at once races the browser starting the save.
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function NotificationsMenu({
  variant = "icon",
  onNavigate,
  notifications = NOTIFICATIONS,
  nowMs = Date.parse(NOW),
}: {
  /** icon：顶栏图标按钮；panel：手机导航面板顶部的 44×44 铃铛 + 未读数字角标。 */
  variant?: "icon" | "panel"
  /** 从通知里跳转页面时的回调（手机端用来顺带收起导航面板）。 */
  onNavigate?: () => void
  /** 真实通知列表（服务端预取）；未传回退模板演示数据。 */
  notifications?: Notification[]
  /** 通知相对时间基准毫秒；未传用 demo 时钟。 */
  nowMs?: number
} = {}) {
  const router = useRouter()
  const items = notifications
  const [feedState, setFeedState] = useState<Feed>(() => initialFeed(items))
  const [open, setOpen] = useState(false)
  const [allOpen, setAllOpen] = useState(false)

  // 服务端再次下发通知（切页/刷新）时并入新条目，保留已有的已读/处理状态。
  useEffect(() => {
    setFeedState((current) => {
      const next: Feed = {}
      for (const notification of items) {
        next[notification.id] = current[notification.id] ?? {
          unread: Boolean(notification.unread),
          outcome: null,
        }
      }
      return next
    })
  }, [items])

  const unreadCount = Object.values(feedState).filter(
    (state) => state.unread
  ).length

  const patch = (id: string, next: Partial<ItemState>) =>
    setFeedState((current) => ({
      ...current,
      [id]: { ...current[id], ...next },
    }))

  const feed: FeedActions = {
    follow: (notification) => {
      patch(notification.id, { unread: false })
      persistRead([notification.id])
      if (!notification.href) return
      setOpen(false)
      setAllOpen(false)
      onNavigate?.()
      if (notification.opens) {
        requestOpen(notification.opens.kind, notification.opens.id)
      }
      router.push(notification.href)
    },
    settle: (notification, action) => {
      if (action.does === "open") return
      const { unread } = feedState[notification.id]
      patch(notification.id, {
        unread: false,
        outcome: action.does,
        wasUnread: unread,
      })
    },
    unsettle: (notification) => {
      const { wasUnread } = feedState[notification.id]
      patch(notification.id, { unread: Boolean(wasUnread), outcome: null })
    },
    download: (notification) => {
      const file = notification.attachment
      if (!file) return
      patch(notification.id, { unread: false })
      file
        .build()
        .then(({ body, type, summary }) => {
          saveFile(file.name, body, type)
          toast.success("CSV downloaded", {
            description: `${file.name}, ${summary}`,
            icon: TOAST_SUCCESS_ICON,
          })
        })
        .catch(() =>
          toast.error("Download failed", {
            description: "This browser blocked the download.",
            icon: TOAST_ERROR_ICON,
          })
        )
    },
  }

  const markAllRead = () => {
    const prior = feedState
    const count = unreadCount
    if (count === 0) return
    const unreadIds = Object.entries(prior)
      .filter(([, state]) => state.unread)
      .map(([id]) => id)
    setFeedState((current) =>
      Object.fromEntries(
        Object.entries(current).map(([id, state]) => [
          id,
          { ...state, unread: false },
        ])
      )
    )
    persistRead(unreadIds)
    toast.success("All caught up", {
      description: `${count === 1 ? "1 notification" : `${count} notifications`} marked as read`,
      icon: TOAST_SUCCESS_ICON,
      duration: UNDO_MS,
      action: {
        label: "Undo",
        onClick: () => {
          setFeedState(prior)
          persistRead(unreadIds, true)
        },
      },
    })
  }

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          aria-label="Open notifications"
          render={
            <Button
              variant={variant === "panel" ? "outline" : "ghost"}
              size="icon"
              aria-label={`Notifications, ${unreadCount} unread`}
              className={
                variant === "panel" ? "relative size-11 shrink-0" : undefined
              }
            />
          }
        >
          <span
            className={
              variant === "panel" ? "inline-flex" : "relative inline-flex"
            }
          >
            <BellIcon
              className="size-4.5 transition-colors"
              aria-hidden="true"
            />
            {unreadCount > 0 &&
              (variant === "panel" ? (
                <span
                  className="absolute -top-1.5 -right-1.5 flex h-4.5 min-w-4.5 items-center justify-center bg-destructive px-1 text-xs font-semibold leading-none text-white"
                  aria-hidden="true"
                >
                  {unreadCount}
                </span>
              ) : (
                <span
                  className="absolute -top-1 -right-1 size-1.5 rounded-full bg-primary ring-2 ring-background"
                  aria-hidden="true"
                />
              ))}
          </span>
        </PopoverTrigger>

        <PopoverContent
          side="bottom"
          align="end"
          sideOffset={8}
          className="w-80 gap-0 !bg-background p-0"
        >
          <NotificationsPanel
            items={items}
            nowMs={nowMs}
            feedState={feedState}
            feed={feed}
            unreadCount={unreadCount}
            onMarkAllRead={markAllRead}
            onViewAll={() => {
              setOpen(false)
              setAllOpen(true)
            }}
          />
        </PopoverContent>
      </Popover>

      <AllNotificationsSheet
        open={allOpen}
        onOpenChange={setAllOpen}
        items={items}
        nowMs={nowMs}
        feedState={feedState}
        feed={feed}
        unreadCount={unreadCount}
        onMarkAllRead={markAllRead}
      />
    </>
  )
}
