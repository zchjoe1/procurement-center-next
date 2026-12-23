"use client"

/**
 * 用户管理手机端卡片（<640 替换 920px 宽表）：
 * 与桌面 MemberCell 同源的头像 + 姓名/账号 + 状态徽章，
 * 浅灰四格纯文本键值，底部平铺桌面行下拉里的审批动作；
 * 手机端按单卡操作，不提供批量复选框。
 */
import { type ReactNode } from "react"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

import { StatusBadge } from "./columns"
import { ROLE_LABELS, type IMember } from "./data"

const dash = (value: string) => value || "—"

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
}

export function MobileMemberCards({
  members,
  onApprove,
  onDisable,
  onEditRole,
  onView,
  currentId,
  emptyMessage,
}: {
  members: IMember[]
  onApprove: (member: IMember) => void
  onDisable: (member: IMember) => void
  onEditRole: (member: IMember) => void
  onView: (member: IMember) => void
  currentId: number
  emptyMessage?: ReactNode
}) {
  if (members.length === 0) {
    return (
      <div className="text-muted-foreground py-4 text-center text-sm">
        {emptyMessage}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3 py-3">
      {members.map((member) => {
        const isSelf = member.userId === currentId
        return (
          <Card key={member.id} size="sm" className="w-full">
            <CardHeader>
              {/* CardHeader 是 Grid：头像与姓名/账号须包在同一格内，才会水平并排。 */}
              <div className="flex min-w-0 items-center gap-2">
                <Avatar className="size-8 shrink-0">
                  <AvatarImage src={member.avatar} alt="" />
                  <AvatarFallback>{initials(member.name)}</AvatarFallback>
                </Avatar>
                <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
                  <CardTitle className="min-w-0 truncate" title={member.name}>
                    {member.name}
                  </CardTitle>
                  <span
                    className="text-muted-foreground min-w-0 truncate text-xs"
                    title={member.email || member.username}
                  >
                    {dash(member.email || member.username)}
                  </span>
                </div>
              </div>
              <CardAction>
                <StatusBadge status={member.status} />
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {/* 与库存/台账手机卡片同款的浅灰数据面板，四格统一纯文本键值。 */}
              <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg bg-muted/40 px-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="text-muted-foreground">角色</div>
                  <div className="truncate font-medium">
                    {ROLE_LABELS[member.role]}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-muted-foreground">NC 工号</div>
                  <div className="truncate font-medium tabular-nums">
                    {dash(member.ncPerson)}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-muted-foreground">最后登录</div>
                  <div className="truncate font-medium tabular-nums">
                    {dash(member.lastActive)}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-muted-foreground">登录 IP</div>
                  <div className="truncate font-medium tabular-nums">
                    {dash(member.loginIp)}
                  </div>
                </div>
              </div>
              {/* 平铺桌面行下拉里的审批动作，手机端不必横滑找操作列。 */}
              <div className="flex flex-wrap items-center gap-2">
                {member.rawStatus !== "approved" ? (
                  <Button type="button" size="sm" onClick={() => onApprove(member)}>
                    批准
                  </Button>
                ) : null}
                {member.rawStatus === "approved" && !isSelf ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onEditRole(member)}
                    >
                      {member.rawRole === "admin" ? "改普通用户" : "改管理员"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onDisable(member)}
                    >
                      禁用
                    </Button>
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={() => onView(member)}
                  className="text-muted-foreground hover:text-foreground text-xs underline-offset-4 hover:underline"
                >
                  查看详情
                </button>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
