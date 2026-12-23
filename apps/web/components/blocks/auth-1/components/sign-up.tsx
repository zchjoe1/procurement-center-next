"use client"

import { useState, type ComponentProps } from "react"
import Link from "next/link"

import { useMounted } from "@/hooks/use-mounted"
import { Logo } from "@/components/app-shell/logo"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Separator } from "@/components/ui/separator"
import { EyeIcon, EyeOffIcon } from "lucide-react"

import { AuthPreviewPanel } from "./auth-preview-panel"
import { validateSignUp } from "./sign-up-validation"

type FormSubmitHandler = NonNullable<ComponentProps<"form">["onSubmit"]>
type FormSubmitEvent = Parameters<FormSubmitHandler>[0]

/** 注册与登录共用左表单右预览的 Auth 版式；空库时引导创建首个管理员，非空库提交后停在原地等审批。 */
export function SignUp({ isBootstrap = false }: { isBootstrap?: boolean }) {
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState<{
    bootstrap: boolean
    message: string
  } | null>(null)
  // 水合前按钮禁用 + method="post" 兜底：原生 GET 会把密码拼进 URL。
  const mounted = useMounted()

  async function handleSubmit(event: FormSubmitEvent) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const input = {
      username: String(data.get("username") ?? ""),
      name: String(data.get("name") ?? ""),
      password: String(data.get("password") ?? ""),
      confirmPassword: String(data.get("confirmPassword") ?? ""),
    }

    const valid = validateSignUp(input)
    if (!valid.ok) {
      setError(valid.message)
      return
    }

    setSubmitting(true)
    setError("")
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: input.username.trim(),
          name: input.name.trim(),
          password: input.password,
        }),
      })
      const payload = (await res.json()) as {
        ok?: boolean
        bootstrap?: boolean
        message?: string
        error?: string
      }
      if (!res.ok || !payload.ok) {
        setError(payload.message ?? payload.error ?? "注册失败，请稍后重试")
        return
      }
      setSubmitted({
        bootstrap: Boolean(payload.bootstrap),
        message:
          payload.message ??
          (payload.bootstrap
            ? "首位管理员账号创建成功，请前往登录"
            : "注册成功，请等待管理员批准"),
      })
    } catch {
      setError("网络错误，请稍后重试")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-[76rem] items-center justify-center gap-8 lg:grid-cols-[minmax(0,400px)_minmax(0,450px)] lg:gap-24 xl:grid-cols-[minmax(0,420px)_minmax(0,490px)] xl:gap-28">
      <section
        data-auth-surface
        className="flex min-w-0 flex-col justify-between py-4 sm:py-6 lg:py-8"
      >
        <div className="flex flex-1 flex-col justify-center">
          <div className="mx-auto flex w-full max-w-90 flex-col gap-6">
            <div className="flex flex-col items-center gap-3 text-center">
              <Logo className="size-10" />
              <div className="flex flex-col gap-1">
                <h1 className="text-xl font-semibold tracking-tight">
                  注册物资采购中心账号
                </h1>
                <p className="text-muted-foreground text-sm">
                  {isBootstrap
                    ? "系统尚未初始化，首个注册账号将自动成为管理员并立即可登录。"
                    : "提交申请后，由管理员批准即可登录。"}
                </p>
              </div>
            </div>

            {submitted ? (
              <div
                role="status"
                className="border-border bg-card flex flex-col items-center gap-3 rounded-lg border p-6 text-center"
              >
                <p className="text-sm font-medium">{submitted.message}</p>
                <p className="text-muted-foreground text-xs">
                  {submitted.bootstrap
                    ? "该账号已自动启用管理员权限，可直接前往登录页使用。"
                    : "批准后可返回登录页使用该账号。"}
                </p>
                <Button
                  nativeButton={false}
                  variant="link"
                  className="h-auto p-0"
                  render={<Link href="/sign-in" />}
                >
                  {submitted.bootstrap ? "前往登录" : "返回登录"}
                </Button>
              </div>
            ) : (
              <form className="flex flex-col gap-4" method="post" onSubmit={handleSubmit}>
                <FieldGroup className="gap-3.5">
                  <Field className="gap-2">
                    <FieldLabel htmlFor="sign-up-username">用户名</FieldLabel>
                    <Input
                      id="sign-up-username"
                      name="username"
                      type="text"
                      autoComplete="username"
                      placeholder="至少 3 个字符"
                      className="bg-background"
                    />
                  </Field>

                  <Field className="gap-2">
                    <FieldLabel htmlFor="sign-up-name">姓名</FieldLabel>
                    <Input
                      id="sign-up-name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      placeholder="请输入真实姓名"
                      className="bg-background"
                    />
                  </Field>

                  <Field className="gap-2">
                    <FieldLabel htmlFor="sign-up-password">密码</FieldLabel>
                    <InputGroup className="bg-background w-full">
                      <InputGroupInput
                        id="sign-up-password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="至少 6 位"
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

                  <Field className="gap-2">
                    <FieldLabel htmlFor="sign-up-confirm-password">
                      确认密码
                    </FieldLabel>
                    <Input
                      id="sign-up-confirm-password"
                      name="confirmPassword"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="再次输入密码"
                      className="bg-background"
                    />
                  </Field>
                </FieldGroup>

                {error ? (
                  <p className="text-destructive text-xs" role="alert">
                    {error}
                  </p>
                ) : null}

                <Button type="submit" className="w-full" disabled={submitting || !mounted}>
                  {submitting
                    ? "提交中…"
                    : isBootstrap
                      ? "创建首个管理员账号"
                      : "提交注册申请"}
                </Button>
              </form>
            )}

            <div className="flex items-center gap-3">
              <Separator className="flex-1" />
              <span className="text-muted-foreground text-xs">
                {isBootstrap ? "首次部署管理员引导" : "账号由管理员审批"}
              </span>
              <Separator className="flex-1" />
            </div>

            <p className="text-muted-foreground text-center text-sm">
              已有账号？{" "}
              <Button
                nativeButton={false}
                variant="link"
                className="h-auto p-0"
                render={<Link href="/sign-in" />}
              >
                登录
              </Button>
            </p>
          </div>
        </div>
      </section>
      <AuthPreviewPanel />
    </div>
  )
}
