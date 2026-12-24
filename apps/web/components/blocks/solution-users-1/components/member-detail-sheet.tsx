"use client"

import { type ReactNode } from "react"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { RoleBadge, StatusBadge } from "./columns"
import { type IMember } from "./data"
import { XIcon, PencilIcon } from "lucide-react"

const mutedIconButtonClassName = "text-muted-foreground hover:text-foreground"

function DetailRow({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-3 px-4 py-1">
      <span className="text-muted-foreground shrink-0 text-sm">{label}</span>
      <span className="flex min-w-0 items-center justify-end gap-1.5 text-sm font-medium">
        {children}
      </span>
    </div>
  )
}

export function MemberDetailSheet({
  member,
  open,
  onOpenChange,
  onEditRole,
  currentId,
}: {
  member: IMember | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onEditRole: (member: IMember) => void
  currentId: number
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="left-auto max-w-none overflow-hidden rounded-xl p-0 outline-none data-[side=right]:top-[calc(1rem+env(safe-area-inset-top))] data-[side=right]:bottom-[calc(1rem+env(safe-area-inset-bottom))] data-[side=right]:right-[calc(1rem+env(safe-area-inset-right))] data-[side=right]:!h-[calc(100vh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] data-[side=right]:w-[min(30rem,calc(100vw-2rem-env(safe-area-inset-left)-env(safe-area-inset-right)))] data-[side=right]:sm:max-w-none"
      >
        {/* Header */}
        <SheetHeader className="shrink-0 p-0">
          <div className="flex min-h-12 items-center justify-between gap-2 border-b px-4">
            <SheetTitle className="min-w-0 truncate text-base font-semibold">
              用户详情
            </SheetTitle>
            <SheetClose
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="关闭"
                  className={mutedIconButtonClassName}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              }
            />
          </div>
          <SheetDescription className="sr-only">
            查看该用户的角色、状态与登录信息。
          </SheetDescription>
        </SheetHeader>

        {/* Content */}
        <div className="min-h-0 flex-1">
          <ScrollArea className="h-full">
            {member ? (
              <div className="flex min-h-full flex-col pb-6">
                <div className="flex items-center gap-3 px-4 py-5">
                  <Avatar className="size-12 shrink-0">
                    <AvatarImage src={member.avatar} alt="" />
                    <AvatarFallback>
                      {member.name
                        .split(" ")
                        .map((n) => n[0])
                        .join("")}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="text-foreground truncate text-sm font-semibold">
                      {member.name}
                    </div>
                    <div className="text-muted-foreground truncate text-xs">
                      {member.title}
                    </div>
                    <div className="text-muted-foreground truncate text-xs">
                      {member.email || member.username}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-0 border-t pt-1">
                  <DetailRow label="登录账号">
                    <span className="truncate" title={member.username}>
                      {member.username}
                    </span>
                  </DetailRow>
                  <DetailRow label="NC工号">
                    <span className="truncate font-mono text-xs">
                      {member.ncPerson || "—"}
                    </span>
                  </DetailRow>
                  <DetailRow label="邮箱">
                    <span className="truncate">{member.email || "—"}</span>
                  </DetailRow>
                  <DetailRow label="角色">
                    <RoleBadge role={member.role} />
                  </DetailRow>
                  <DetailRow label="状态">
                    <StatusBadge status={member.status} />
                  </DetailRow>
                  <DetailRow label="最后登录">{member.lastActive}</DetailRow>
                  <DetailRow label="登录IP">
                    <span className="truncate font-mono text-xs">
                      {member.loginIp || "—"}
                    </span>
                  </DetailRow>
                  <DetailRow label="用户编号">
                    <span className="truncate font-mono text-xs">
                      {member.userId}
                    </span>
                  </DetailRow>
                </div>
              </div>
            ) : null}
          </ScrollArea>
        </div>

        {/* Footer */}
        <SheetFooter className="bg-background shrink-0 border-t">
          <div className="flex w-full gap-2">
            <Button
              type="button"
              className="min-w-0 flex-1"
              disabled={!member || member.userId === currentId}
              onClick={() => {
                if (!member) return
                onEditRole(member)
                onOpenChange(false)
              }}
            >
              <PencilIcon aria-hidden="true" />
              修改角色
            </Button>
            <SheetClose
              render={
                <Button
                  type="button"
                  variant="outline"
                  className="min-w-0 flex-1"
                >
                  关闭
                </Button>
              }
            />
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}