"use client"

import { memo, useState } from "react"
import { Badge } from "@/components/reui/badge"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import {
  DataGridTableRowSelect,
  DataGridTableRowSelectAll,
} from "@/components/reui/data-grid/data-grid-table"
import { Row, type ColumnDef } from "@tanstack/react-table"
import { cn } from "cn"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import {
  ROLE_LABELS,
  STATUS_LABELS,
  MemberRole,
  MemberStatus,
  type IMember,
} from "./data"
import { MoreHorizontalIcon, EyeIcon, PencilIcon, SendIcon, PauseCircleIcon, Trash2Icon, KeyRoundIcon } from "lucide-react"

// ── Status badge ──

const statusConfig: Record<MemberStatus, { dot: string }> = {
  Active: { dot: "bg-emerald-500" },
  Invited: { dot: "bg-amber-500" },
  Suspended: { dot: "bg-red-500" },
  Deactivated: { dot: "bg-muted-foreground" },
}

export function StatusBadge({ status }: { status: MemberStatus }) {
  return (
    <Badge variant="outline">
      <span
        className={cn(
          "size-1.5 shrink-0 rounded-full!",
          statusConfig[status].dot
        )}
      />
      {STATUS_LABELS[status]}
    </Badge>
  )
}

// ── Role badge ──

const roleConfig: Record<
  MemberRole,
  { variant: React.ComponentProps<typeof Badge>["variant"] }
> = {
  Owner: { variant: "primary-outline" },
  Admin: { variant: "info-outline" },
  Member: { variant: "secondary" },
  Billing: { variant: "warning-outline" },
  Guest: { variant: "outline" },
  "Support Agent": { variant: "secondary" },
}

export function RoleBadge({ role }: { role: MemberRole }) {
  return <Badge variant={roleConfig[role].variant}>{ROLE_LABELS[role]}</Badge>
}

// ── Member cell (same layout as the donor ContactCell) ──

const MemberCell = memo(function MemberCell({
  row,
}: {
  row: Row<DataGridFeatures, IMember>
}) {
  const o = row.original

  return (
    <div className="flex items-center gap-2">
      <Avatar className="size-8 shrink-0">
        <AvatarImage src={o.avatar} alt="" />
        <AvatarFallback>
          {o.name
            .split(" ")
            .map((n) => n[0])
            .join("")}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <div className="text-foreground line-clamp-1 font-medium" title={o.name}>
          {o.name}
        </div>
        <div
          className="text-muted-foreground line-clamp-1 text-xs"
          title={o.email || o.username}
        >
          {o.email || o.username}
        </div>
      </div>
    </div>
  )
})

// ── Actions cell ──

export function ActionsCell({
  row,
  onEditRole,
  onView,
  onApprove,
  onDisable,
  onRemove,
  onResetPassword,
  currentId,
}: {
  row: Row<DataGridFeatures, IMember>
  onEditRole: (member: IMember) => void
  onView: (member: IMember) => void
  onApprove: (member: IMember) => void
  onDisable: (member: IMember) => void
  onRemove: (member: IMember) => void
  onResetPassword: (member: IMember, password: string) => void
  currentId: number
}) {
  const [removeOpen, setRemoveOpen] = useState(false)
  const [pwdOpen, setPwdOpen] = useState(false)
  const [newPwd, setNewPwd] = useState("")
  const member = row.original
  const isSelf = member.userId === currentId

  const handleRemoveConfirm = () => {
    setRemoveOpen(false)
    onRemove(member)
  }

  const handleResetPwd = () => {
    if (newPwd.length < 6) return
    setPwdOpen(false)
    onResetPassword(member, newPwd)
    setNewPwd("")
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              size="icon"
              variant="ghost"
              className="size-7"
              aria-label="行操作"
            />
          }
        >
          <MoreHorizontalIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="bottom" align="end" className="w-44">
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => onView(member)}>
              <EyeIcon className="size-4" aria-hidden="true" />
              查看详情
            </DropdownMenuItem>
            <DropdownMenuItem disabled={isSelf} onClick={() => onEditRole(member)}>
              <PencilIcon className="size-4" aria-hidden="true" />
              修改角色
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => { setNewPwd(""); setPwdOpen(true) }}>
              <KeyRoundIcon className="size-4" aria-hidden="true" />
              重置密码
            </DropdownMenuItem>
            {member.rawStatus === "pending" ? (
              <DropdownMenuItem onClick={() => onApprove(member)}>
                <SendIcon className="size-4" aria-hidden="true" />
                批准
              </DropdownMenuItem>
            ) : null}
            {member.rawStatus === "approved" ? (
              <DropdownMenuItem disabled={isSelf} onClick={() => onDisable(member)}>
                <PauseCircleIcon className="size-4" aria-hidden="true" />
                停用
              </DropdownMenuItem>
            ) : null}
            {member.rawStatus === "disabled" ? (
              <DropdownMenuItem onClick={() => onApprove(member)}>
                <SendIcon className="size-4" aria-hidden="true" />
                重新启用
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => setRemoveOpen(true)}
            >
              <Trash2Icon className="size-4" aria-hidden="true" />
              {member.rawStatus === "pending" ? "拒绝申请" : "删除账号"}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={removeOpen} onOpenChange={setRemoveOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {member.rawStatus === "pending" ? "拒绝注册申请？" : "删除账号？"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {member.rawStatus === "pending" ? (
                <>将拒绝 <span className="text-foreground font-medium">{member.name}</span> 的注册申请并删除该账号，此操作不可撤销。</>
              ) : (
                <>将删除 <span className="text-foreground font-medium">{member.name}</span> 的账号及其全部会话，此操作不可撤销。</>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={handleRemoveConfirm}
            >
              {member.rawStatus === "pending" ? "确认拒绝" : "确认删除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={pwdOpen} onOpenChange={setPwdOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>重置密码</DialogTitle>
            <DialogDescription>
              为 <span className="text-foreground font-medium">{member.name}</span> 设置新密码（至少 6 位）。重置后该账号所有会话立即失效，需重新登录。
            </DialogDescription>
          </DialogHeader>
          <Input
            type="password"
            value={newPwd}
            onChange={(e) => setNewPwd(e.target.value)}
            placeholder="新密码（至少 6 位）"
            autoFocus
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setPwdOpen(false)}>取消</Button>
            <Button onClick={handleResetPwd} disabled={newPwd.length < 6}>确认重置</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

// ── Column definitions ──

interface ColumnHandlers {
  onEditRole: (member: IMember) => void
  onView: (member: IMember) => void
  onApprove: (member: IMember) => void
  onDisable: (member: IMember) => void
  onRemove: (member: IMember) => void
  onResetPassword: (member: IMember, password: string) => void
  currentId: number
}

export function createMemberColumns({
  onEditRole,
  onView,
  onApprove,
  onDisable,
  onRemove,
  onResetPassword,
  currentId,
}: ColumnHandlers): ColumnDef<DataGridFeatures, IMember>[] {
  return [
    {
      id: "select",
      header: () => <DataGridTableRowSelectAll />,
      cell: ({ row }) => <DataGridTableRowSelect row={row} />,
      enableSorting: false,
      size: 40,
      enableResizing: false,
      enableHiding: false,
      meta: {
        skeleton: <Skeleton className="mx-auto size-5" />,
      },
    },
    {
      accessorKey: "name",
      id: "name",
      header: ({ column }) => (
        <DataGridColumnHeader
          title="用户"
          visibility={true}
          column={column}
        />
      ),
      cell: ({ row }) => <MemberCell row={row} />,
      enableSorting: true,
      enableHiding: false,
      enableResizing: true,
      minSize: 220,
      meta: {
        headerTitle: "用户",
        autoSize: true,
        skeleton: (
          <div className="flex min-w-0 items-center gap-2">
            <Skeleton className="size-8 shrink-0 rounded-full" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-3 w-40" />
            </div>
          </div>
        ),
      },
    },
    {
      accessorKey: "role",
      id: "role",
      header: ({ column }) => (
        <DataGridColumnHeader title="角色" visibility={true} column={column} />
      ),
      cell: ({ row }) => <RoleBadge role={row.original.role} />,
      size: 120,
      enableSorting: true,
      enableHiding: true,
      enableResizing: true,
      meta: {
        headerTitle: "角色",
        skeleton: <Skeleton className="h-6 w-16 rounded-full" />,
      },
    },
    {
      accessorKey: "status",
      id: "status",
      header: ({ column }) => (
        <DataGridColumnHeader
          title="状态"
          visibility={true}
          column={column}
        />
      ),
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
      size: 120,
      enableSorting: true,
      enableHiding: true,
      enableResizing: true,
      meta: {
        headerTitle: "状态",
        skeleton: <Skeleton className="h-6 w-24 rounded-full" />,
      },
    },
    {
      accessorKey: "ncPerson",
      id: "ncPerson",
      header: ({ column }) => (
        <DataGridColumnHeader title="NC工号" visibility={true} column={column} />
      ),
      cell: ({ row }) => (
        <span className="text-muted-foreground font-mono text-xs">
          {row.original.ncPerson || "—"}
        </span>
      ),
      size: 110,
      enableSorting: false,
      enableHiding: true,
      enableResizing: true,
      meta: {
        headerTitle: "NC工号",
        skeleton: <Skeleton className="h-4 w-16" />,
      },
    },
    {
      accessorKey: "lastActiveIso",
      id: "lastActive",
      header: ({ column }) => (
        <DataGridColumnHeader
          title="最后登录"
          visibility={true}
          column={column}
        />
      ),
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.lastActive}
        </span>
      ),
      size: 130,
      enableSorting: true,
      enableHiding: true,
      enableResizing: true,
      meta: {
        headerTitle: "最后登录",
        skeleton: <Skeleton className="h-4 w-28" />,
      },
    },
    {
      accessorKey: "loginIp",
      id: "loginIp",
      header: ({ column }) => (
        <DataGridColumnHeader
          title="登录IP"
          visibility={true}
          column={column}
        />
      ),
      cell: ({ row }) => (
        <span className="text-muted-foreground font-mono text-xs">
          {row.original.loginIp || "—"}
        </span>
      ),
      size: 120,
      enableSorting: false,
      enableHiding: true,
      enableResizing: true,
      meta: {
        headerTitle: "登录IP",
        skeleton: <Skeleton className="h-4 w-24" />,
      },
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <ActionsCell
          row={row}
          onEditRole={onEditRole}
          onView={onView}
          onApprove={onApprove}
          onDisable={onDisable}
          onRemove={onRemove}
          onResetPassword={onResetPassword}
          currentId={currentId}
        />
      ),
      size: 60,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      meta: {
        skeleton: <Skeleton className="mx-auto size-7 rounded-md" />,
      },
    },
  ]
}