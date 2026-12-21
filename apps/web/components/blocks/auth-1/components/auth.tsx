"use client"

import { useState, type ComponentProps } from "react"
import { useRouter } from "next/navigation"

import { LANDING_STORAGE_KEY } from "@/features/account/components/data"

import { AuthPreviewPanel } from "./auth-preview-panel"
import { ForgotPasswordDialog } from "./forgot-password-dialog"
import { LoginForm } from "./login-form"

type FormSubmitHandler = NonNullable<ComponentProps<"form">["onSubmit"]>
type FormSubmitEvent = Parameters<FormSubmitHandler>[0]

export function Auth() {
  const router = useRouter()
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)

  /**
   * 提交走 `/api/auth/login`（与 auth-2 / auth-5 已验证的同一套），成功后按 `?next=` 跳转。
   * 官方 demo 的 handleSubmit 只 preventDefault，这里换成真登录；版式与样式不动。
   */
  async function handleSubmit(event: FormSubmitEvent) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const username = String(data.get("username") ?? "").trim()
    const password = String(data.get("password") ?? "")

    if (!username || !password) {
      setError("请输入账号和密码")
      return
    }

    setSubmitting(true)
    setError("")
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      })
      const payload = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !payload.ok) {
        setError(payload.error ?? "登录失败，请稍后重试")
        return
      }
      const next = new URLSearchParams(window.location.search).get("next")
      // 无显式 next 时用偏好设置里存的登录落地页；无偏好回首页。
      const landing = window.localStorage.getItem(LANDING_STORAGE_KEY)
      const fallback = landing && landing.startsWith("/") ? landing : "/"
      router.push(next && next.startsWith("/") ? next : fallback)
      router.refresh()
    } catch {
      setError("网络错误，请稍后重试")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-[76rem] grid-cols-1 items-center justify-center gap-8 lg:grid-cols-[minmax(0,400px)_minmax(0,450px)] lg:gap-24 xl:grid-cols-[minmax(0,420px)_minmax(0,490px)] xl:gap-28">
      {/* Form */}
      <LoginForm
        showPassword={showPassword}
        onTogglePassword={() => setShowPassword((current) => !current)}
        onSubmit={handleSubmit}
        error={error}
        submitting={submitting}
        onForgotPassword={() => setForgotOpen(true)}
      />
      {/* Preview */}
      <AuthPreviewPanel />
      <ForgotPasswordDialog open={forgotOpen} onOpenChange={setForgotOpen} />
    </div>
  )
}