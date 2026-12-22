"use client"

import { type FormEvent, useState } from "react"

import { CircleCheckIcon } from "lucide-react"

import { useMounted } from "@/hooks/use-mounted"
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

/**
 * 登录页「忘记密码」：提交登录用户名，生成一条待管理员处理的重置申请。
 * 系统没有对外发信通道，所以不做自助改密——管理员在「用户管理」里重置密码后，
 * 用户用新密码登录即可；无论账号是否存在，提示语完全一致（不暴露账号）。
 */
export function ForgotPasswordDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [username, setUsername] = useState("")
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [submitting, setSubmitting] = useState(false)
  // 水合前按钮禁用 + method="post" 兜底，避免原生 GET 把输入拼进 URL。
  const mounted = useMounted()

  const reset = () => {
    setUsername("")
    setError("")
    setMessage("")
  }

  const handleOpenChange = (next: boolean) => {
    if (submitting) return
    if (!next) reset()
    onOpenChange(next)
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const name = username.trim()
    if (!name) {
      setError("请输入用户名")
      return
    }
    setError("")
    setSubmitting(true)
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: name }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        message?: string
      }
      if (!res.ok || !data.ok) {
        setError(data.error || "提交失败，请稍后重试")
        return
      }
      setMessage(data.message || "已提交重置申请，请等管理员处理。")
    } catch {
      setError("网络异常，请稍后重试")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>忘记密码</DialogTitle>
          <DialogDescription>
            输入登录用户名，提交后由管理员重置密码。重置后请用新密码登录。
          </DialogDescription>
        </DialogHeader>

        {message ? (
          <Alert variant="success" role="status">
            <CircleCheckIcon aria-hidden="true" />
            <AlertTitle>申请已提交</AlertTitle>
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        ) : (
          <form className="flex flex-col gap-4" method="post" onSubmit={onSubmit} noValidate>
            <Field className="gap-1.5" data-invalid={error || undefined}>
              <FieldLabel htmlFor="forgot-username" className="leading-none">
                用户名
              </FieldLabel>
              <Input
                id="forgot-username"
                name="username"
                type="text"
                autoComplete="username"
                placeholder="输入登录用户名"
                value={username}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "forgot-username-error" : undefined}
                onChange={(e) => {
                  setUsername(e.target.value)
                  if (error) setError("")
                }}
              />
              {error ? (
                <FieldError
                  id="forgot-username-error"
                  errors={[{ message: error }]}
                />
              ) : null}
            </Field>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => handleOpenChange(false)}
              >
                取消
              </Button>
              <Button type="submit" disabled={submitting || !mounted}>
                {submitting ? "提交中…" : "提交申请"}
              </Button>
            </DialogFooter>
          </form>
        )}

        {message ? (
          <DialogFooter>
            <Button type="button" onClick={() => handleOpenChange(false)}>
              知道了
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
