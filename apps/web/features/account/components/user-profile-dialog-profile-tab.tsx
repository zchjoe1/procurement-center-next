"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/reui/badge"
import { FieldGroup } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

import { PROFILE_DIALOG_SURFACE } from "./data"
import { SettingRow } from "./user-profile-dialog-fields"
import { SETTINGS_FIELD_GROUP_CLASS } from "./user-profile-dialog-shared"

/** /api/auth/profile 带出的当前账号（只读：账号由管理员在用户审批中管理）。 */
type ProfileUser = {
  username: string
  name: string
  role: string
  status: string
}

const ROLE_TEXT: Record<string, string> = {
  admin: "管理员",
  viewer: "查看者",
}

const STATUS_TEXT: Record<string, string> = {
  active: "正常",
  /** 注册账号经管理员审批后的状态。 */
  approved: "已通过",
  pending: "待审批",
  disabled: "已停用",
}

const STATUS_BADGE: Record<string, "success-light" | "warning-light" | "destructive"> = {
  active: "success-light",
  approved: "success-light",
  pending: "warning-light",
  disabled: "destructive",
}

/** 只读输入框：样式与可编辑态一致，禁用输入防止误解。 */
function ReadOnlyInput({ id, value }: { id: string; value: string }) {
  return (
    <Input
      id={id}
      value={value}
      readOnly
      disabled
      aria-readonly="true"
      className="w-full"
    />
  )
}

export function ProfileTabContent() {
  const [user, setUser] = useState<ProfileUser | null>(null)

  useEffect(() => {
    let alive = true
    fetch("/api/auth/profile")
      .then(async (res) => {
        const data = (await res.json()) as { ok?: boolean; user?: ProfileUser }
        if (alive && data.ok && data.user) setUser(data.user)
      })
      .catch(() => {
        if (alive) toast.error("账号信息加载失败，请重开对话框")
      })
    return () => {
      alive = false
    }
  }, [])

  return (
    <FieldGroup className={SETTINGS_FIELD_GROUP_CLASS}>
      <SettingRow
        title={PROFILE_DIALOG_SURFACE.profilePhotoLabel}
        description={PROFILE_DIALOG_SURFACE.profilePhotoDescription}
      >
        <span className="text-muted-foreground text-sm">
          侧栏显示姓名缩写，不设照片。
        </span>
      </SettingRow>

      <SettingRow
        title={PROFILE_DIALOG_SURFACE.nameLabel}
        description={PROFILE_DIALOG_SURFACE.nameDescription}
        labelFor="profile-name"
      >
        <ReadOnlyInput
          id="profile-name"
          value={user?.name ?? "加载中…"}
        />
      </SettingRow>

      <SettingRow
        title={PROFILE_DIALOG_SURFACE.usernameLabel}
        description={PROFILE_DIALOG_SURFACE.usernameDescription}
        labelFor="profile-username"
      >
        <ReadOnlyInput
          id="profile-username"
          value={user?.username ?? "加载中…"}
        />
      </SettingRow>

      <SettingRow
        title={PROFILE_DIALOG_SURFACE.roleLabel}
        description={PROFILE_DIALOG_SURFACE.roleDescription}
        labelFor="profile-role"
      >
        <ReadOnlyInput
          id="profile-role"
          value={user ? (ROLE_TEXT[user.role] ?? user.role) : "加载中…"}
        />
      </SettingRow>

      <SettingRow
        title={PROFILE_DIALOG_SURFACE.statusLabel}
        description={PROFILE_DIALOG_SURFACE.statusDescription}
      >
        {user ? (
          <Badge variant={STATUS_BADGE[user.status] ?? "secondary"}>
            {STATUS_TEXT[user.status] ?? user.status}
          </Badge>
        ) : (
          <span className="text-muted-foreground text-sm">加载中…</span>
        )}
      </SettingRow>
    </FieldGroup>
  )
}
