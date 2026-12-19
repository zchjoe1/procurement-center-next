"use client"

import { useState, type ComponentProps } from "react"
import { useRouter } from "next/navigation"
import { Frame, FramePanel } from "@/components/reui/frame"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Separator } from "@/components/ui/separator"
import { EyeIcon, EyeOffIcon } from "lucide-react"

import { AUTH8_PROVIDERS } from "./data"

type FormSubmitHandler = NonNullable<ComponentProps<"form">["onSubmit"]>
type FormSubmitEvent = Parameters<FormSubmitHandler>[0]

/**
 * 登录表单（借 auth-8 的居中卡片版式）。
 *
 * 与样板 auth-8 的差异，全部是内容适配，布局 className 一处未动：
 * · IconPlaceholder 换成 lucide 眼睛图标（本项目没有 create 应用）；
 * · 文案等价中文化；
 * · 提交走 `/api/auth/login`（auth-5 已接好的同一套），成功后按 `?next=` 跳转。
 * 社交登录按钮按「不改布局」保留原位（暂无对应后端）。
 */
export function LoginForm() {
  const router = useRouter()
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)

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
      router.push(next && next.startsWith("/") ? next : "/")
      router.refresh()
    } catch {
      setError("网络错误，请稍后重试")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Frame spacing="lg" className="w-full max-w-md shadow-xs shadow-black/5">
      {/* Content */}
      <FramePanel className="flex flex-col gap-6 p-6 sm:p-8">
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-foreground text-xl font-semibold tracking-tight text-balance">
            登录物资采购中心
          </h1>
          <p className="text-muted-foreground text-sm text-pretty">
            使用内部账号登录。
          </p>
        </div>

        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <FieldGroup className="gap-3.5">
            <Field className="gap-2">
              <FieldLabel htmlFor="auth-8-identifier">账号</FieldLabel>
              <InputGroup className="w-full">
                <InputGroupInput
                  id="auth-8-identifier"
                  name="username"
                  type="text"
                  autoComplete="username"
                  placeholder="请输入账号"
                  required
                />
              </InputGroup>
            </Field>

            <Field className="gap-2">
              <div className="flex items-center justify-between gap-3">
                <FieldLabel htmlFor="auth-8-password">密码</FieldLabel>
                <Button
                  type="button"
                  variant="link"
                  className="text-muted-foreground h-auto p-0 text-xs font-normal"
                >
                  忘记密码？
                </Button>
              </div>

              <InputGroup className="w-full">
                <InputGroupInput
                  id="auth-8-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="请输入密码"
                  required
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    type="button"
                    size="icon-xs"
                    className="text-muted-foreground hover:text-foreground"
                    aria-label={
                      showPassword ? "隐藏密码" : "显示密码"
                    }
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((current) => !current)}
                  >
                    {showPassword ? (
                      <EyeOffIcon aria-hidden="true" className="size-4" />
                    ) : (
                      <EyeIcon aria-hidden="true" className="size-4" />
                    )}
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </Field>
          </FieldGroup>

          {error ? (
            <p className="text-destructive text-xs" role="alert">
              {error}
            </p>
          ) : null}

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "登录中…" : "登录"}
          </Button>
        </form>

        {/* ⛔ 手机端（<sm）隐藏社交区：三个死按钮在窄屏上占半屏、把登录框
            挤到中间（2026-11-30 老板「手机端不好看」）；桌面保持模板原样。 */}
        <div className="hidden items-center gap-3 sm:flex">
          <Separator className="flex-1" />
          <span className="text-muted-foreground text-xs">
            或使用以下方式登录
          </span>
          <Separator className="flex-1" />
        </div>

        <div className="hidden gap-2.5 sm:grid">
          {AUTH8_PROVIDERS.map((provider) => (
            <Button
              key={provider.id}
              type="button"
              variant="outline"
              className="h-10 w-full justify-center gap-2.5 px-4"
            >
              {provider.logo}
              <span>{provider.label}</span>
            </Button>
          ))}
        </div>

        <p className="text-muted-foreground text-center text-sm">
          还没有账号？{" "}
          <Button type="button" variant="link" className="h-auto p-0">
            立即注册
          </Button>
        </p>
      </FramePanel>
    </Frame>
  )
}
