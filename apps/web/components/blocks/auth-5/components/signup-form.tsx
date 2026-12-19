"use client"

import { useState, type ComponentProps } from "react"
import { useRouter } from "next/navigation"
import { ArrowRightIcon, EyeIcon, EyeOffIcon } from "lucide-react"

import {
  Frame,
  FrameDescription,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"

type FormSubmitHandler = NonNullable<ComponentProps<"form">["onSubmit"]>
type FormSubmitEvent = Parameters<FormSubmitHandler>[0]

/**
 * 登录表单（借 auth-5 的分屏版式）。
 *
 * 与样板 auth-5 的差异，全部是内容适配，className 一处未动：
 * · 原标题是「开始 14 天试用」，这里换成登录；
 * · OAuth（Google/GitHub）和条款勾选删掉了 —— 没有对应后端，留着是死按钮；
 * · 邮箱字段改成账号，提交走 `/api/auth/login`，成功后按 `?next=` 跳转。
 */
export function SignupForm() {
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
    // ⛔ 窄屏（<lg 单列）时给卡片封顶：父级 grid 在单列下是 w-full，
    //    744 的 iPad 竖屏会把表单拉到 648px 宽、输入框 600 多，明显失衡。
    <Frame className="w-full max-w-xl md:max-w-none">
      {/* Content */}
      <FramePanel className="space-y-7 p-6 sm:space-y-8">
        <div className="space-y-2">
          <FrameTitle className="text-xl tracking-tight">
            登录物资采购中心
          </FrameTitle>
          <FrameDescription>使用内部账号登录。</FrameDescription>
        </div>

        <form className="flex flex-col gap-6" onSubmit={handleSubmit}>
          <FieldGroup className="gap-5">
            <Field className="gap-2">
              <FieldLabel htmlFor="auth-5-username">账号</FieldLabel>
              <Input
                id="auth-5-username"
                name="username"
                type="text"
                autoComplete="username"
                placeholder="请输入账号"
                required
              />
            </Field>

            <Field className="gap-2">
              <div className="flex items-center justify-between gap-3">
                <FieldLabel htmlFor="auth-5-password">密码</FieldLabel>
                <Button
                  type="button"
                  variant="link"
                  className="text-muted-foreground h-auto cursor-pointer p-0 text-xs font-normal"
                >
                  忘记密码？
                </Button>
              </div>
              <InputGroup>
                <InputGroupInput
                  id="auth-5-password"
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
                    aria-label={showPassword ? "隐藏密码" : "显示密码"}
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

          <Button type="submit" className="mt-1.5 w-full" disabled={submitting}>
            {submitting ? "登录中…" : "登录"}
            <ArrowRightIcon aria-hidden="true" data-icon="inline-end" />
          </Button>

          <p className="text-muted-foreground text-center text-sm">
            还没有账号？{" "}
            <Button
              type="button"
              variant="link"
              className="h-auto cursor-pointer p-0"
            >
              注册
            </Button>
          </p>
        </form>
      </FramePanel>
    </Frame>
  )
}
