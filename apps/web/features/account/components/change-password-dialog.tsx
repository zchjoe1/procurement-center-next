"use client"

import { type FormEvent, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"

type FieldKey = "current" | "next" | "confirm"
type FormErrors = Partial<Record<FieldKey | "form", string>>

const FIELD_IDS: Record<FieldKey, { input: string; error: string }> = {
  current: { input: "change-password-current", error: "change-password-current-error" },
  next: { input: "change-password-new", error: "change-password-new-error" },
  confirm: { input: "change-password-confirm", error: "change-password-confirm-error" },
}

/**
 * 个人修改密码弹窗（头像菜单「修改密码」入口）。
 * 调 POST /api/auth/change-password：当前密码 + 新密码 ≥6 位 + 确认一致；
 * 成功只保留当前会话，其它设备全部退出。
 * 表单结构/错误提示与登录页同一套 Field/FieldLabel/FieldError。
 */
export function ChangePasswordDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [errors, setErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)

  const reset = () => {
    setCurrentPassword("")
    setNewPassword("")
    setConfirmPassword("")
    setErrors({})
  }

  const handleOpenChange = (next: boolean) => {
    if (saving) return
    if (!next) reset()
    onOpenChange(next)
  }

  const clearError = (key: FieldKey) => {
    setErrors((prev) => (prev[key] || prev.form ? { ...prev, [key]: undefined, form: undefined } : prev))
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (newPassword.length < 6) {
      setErrors({ next: "新密码至少 6 位" })
      return
    }
    if (newPassword === currentPassword) {
      setErrors({ next: "新密码不能与当前密码相同" })
      return
    }
    if (newPassword !== confirmPassword) {
      setErrors({ confirm: "两次输入的新密码不一致" })
      return
    }
    setErrors({})
    setSaving(true)
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        const message = data.error || "修改失败，请稍后重试"
        if (message.includes("当前密码")) {
          setErrors({ current: message })
        } else if (message.includes("新密码")) {
          setErrors({ next: message })
        } else {
          setErrors({ form: message })
        }
        return
      }
      toast.success("密码已修改，其他设备已退出登录")
      reset()
      onOpenChange(false)
    } catch {
      setErrors({ form: "网络异常，请稍后重试" })
    } finally {
      setSaving(false)
    }
  }

  const renderField = (
    key: FieldKey,
    label: string,
    value: string,
    onChange: (value: string) => void,
    autoComplete: string
  ) => {
    const invalid = Boolean(errors[key])
    return (
      <Field className="gap-1.5" data-invalid={invalid || undefined}>
        <FieldLabel htmlFor={FIELD_IDS[key].input} className="leading-none">
          {label}
        </FieldLabel>
        <Input
          id={FIELD_IDS[key].input}
          type="password"
          autoComplete={autoComplete}
          value={value}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? FIELD_IDS[key].error : undefined}
          onChange={(e) => {
            onChange(e.target.value)
            clearError(key)
          }}
        />
        {invalid ? (
          <FieldError
            id={FIELD_IDS[key].error}
            errors={[{ message: errors[key] }]}
          />
        ) : null}
      </Field>
    )
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>修改密码</DialogTitle>
          <DialogDescription>
            修改成功后，其他设备上的登录会退出，当前设备保持登录。
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-3.5" noValidate>
          <FieldGroup className="gap-3">
            {renderField("current", "当前密码", currentPassword, setCurrentPassword, "current-password")}
            {renderField("next", "新密码（至少 6 位）", newPassword, setNewPassword, "new-password")}
            {renderField("confirm", "确认新密码", confirmPassword, setConfirmPassword, "new-password")}
          </FieldGroup>
          {errors.form ? <FieldError errors={[{ message: errors.form }]} /> : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={saving}
            >
              取消
            </Button>
            <Button
              type="submit"
              disabled={saving || !currentPassword || !newPassword || !confirmPassword}
            >
              {saving ? "保存中…" : "保存新密码"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
