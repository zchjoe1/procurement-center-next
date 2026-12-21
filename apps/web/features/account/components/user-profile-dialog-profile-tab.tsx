"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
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
  ncPerson?: string
  email?: string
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
  const [ncPerson, setNcPerson] = useState("")
  const [email, setEmail] = useState("")
  const [saving, setSaving] = useState<"" | "ncPerson" | "email">("")

  useEffect(() => {
    let alive = true
    fetch("/api/auth/profile")
      .then(async (res) => {
        const data = (await res.json()) as { ok?: boolean; user?: ProfileUser }
        if (alive && data.ok && data.user) {
          setUser(data.user)
          setNcPerson(data.user.ncPerson ?? "")
          setEmail(data.user.email ?? "")
        }
      })
      .catch(() => {
        if (alive) toast.error("账号信息加载失败，请重开对话框")
      })
    return () => {
      alive = false
    }
  }, [])

  async function saveField(field: "ncPerson" | "email") {
    const value = (field === "ncPerson" ? ncPerson : email).trim()
    setSaving(field)
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: value }),
      })
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string; user?: { ncPerson?: string; email?: string } }
        | null
      if (!res.ok || !data?.ok) throw new Error(data?.error || "保存失败")
      const saved = data.user?.[field] ?? value
      setUser((prev) => (prev ? { ...prev, [field]: saved } : prev))
      if (field === "ncPerson") setNcPerson(saved)
      else setEmail(saved)
      toast.success(field === "ncPerson" ? "工号已绑定" : "邮箱已保存")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败")
    } finally {
      setSaving("")
    }
  }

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
        title="工号绑定"
        description="绑定本人在用友 NC 的工号（如 000271），保存后即时生效。"
        labelFor="profile-nc-person"
      >
        <div className="flex w-full items-center gap-2">
          <Input
            id="profile-nc-person"
            value={ncPerson}
            onChange={(event) => setNcPerson(event.target.value)}
            placeholder="如 000271"
            disabled={!user || saving === "ncPerson"}
            className="w-full"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!user || saving === "ncPerson"}
            onClick={() => void saveField("ncPerson")}
          >
            {saving === "ncPerson" ? "保存中…" : "绑定"}
          </Button>
        </div>
      </SettingRow>

      <SettingRow
        title="邮箱"
        description="联系邮箱（选填），与登录账号分开保存。"
        labelFor="profile-email"
      >
        <div className="flex w-full items-center gap-2">
          <Input
            id="profile-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@example.com"
            disabled={!user || saving === "email"}
            className="w-full"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!user || saving === "email"}
            onClick={() => void saveField("email")}
          >
            {saving === "email" ? "保存中…" : "保存邮箱"}
          </Button>
        </div>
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
