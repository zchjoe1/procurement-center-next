import { type ComponentProps } from "react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { EyeIcon, EyeOffIcon } from "lucide-react"

import { useMounted } from "@/hooks/use-mounted"
import { Logo } from "@/components/app-shell/logo"

type FormSubmitHandler = NonNullable<ComponentProps<"form">["onSubmit"]>
type FormSubmitEvent = Parameters<FormSubmitHandler>[0]

export function LoginForm({
  showPassword,
  onTogglePassword,
  onSubmit,
  error,
  submitting,
  onForgotPassword,
}: {
  showPassword: boolean
  onTogglePassword: () => void
  onSubmit: (event: FormSubmitEvent) => void
  error: string
  submitting: boolean
  onForgotPassword?: () => void
}) {
  // 水合前原生提交会以 GET 把表单字段拼进 URL（密码会落进历史/日志），
  // 所以按钮在水合前禁用，表单本身也用 method="post" 兜底。
  const mounted = useMounted()
  return (
    <section
      data-auth-surface
      className="flex min-w-0 flex-col justify-between py-4 sm:py-6 lg:py-8"
    >
      {/* Heading */}
      <div className="flex flex-1 flex-col justify-center">
        <div className="mx-auto flex w-full max-w-90 flex-col gap-6">
          <div className="flex flex-col items-center gap-3 text-center">
            <Logo className="size-10" />

            <div className="flex flex-col gap-1">
              <h1 className="text-xl font-semibold tracking-tight">
                登录物资采购中心
              </h1>
              <p className="text-muted-foreground text-sm">欢迎回来。</p>
            </div>
          </div>

          <form className="flex flex-col gap-4" method="post" onSubmit={onSubmit}>
            <FieldGroup className="gap-3.5">
              <Field className="gap-2">
                <FieldLabel htmlFor="auth-1-identifier">
                  邮箱或用户名
                </FieldLabel>
                <Input
                  id="auth-1-identifier"
                  name="username"
                  type="text"
                  autoComplete="username"
                  placeholder="邮箱或用户名"
                  className="bg-background"
                />
              </Field>

              <Field className="gap-2">
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="auth-1-password">密码</FieldLabel>
                  {onForgotPassword ? (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="text-muted-foreground hover:text-foreground h-auto p-0 text-xs font-normal"
                      onClick={onForgotPassword}
                    >
                      忘记密码？
                    </Button>
                  ) : null}
                </div>

                <InputGroup className="bg-background w-full">
                  <InputGroupInput
                    id="auth-1-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="输入密码"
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
                      onClick={onTogglePassword}
                    >
                      {showPassword ? (
                        <EyeOffIcon
                          aria-hidden="true"
                          className="size-4"
                        />
                      ) : (
                        <EyeIcon
                          aria-hidden="true"
                          className="size-4"
                        />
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

            <Button type="submit" className="w-full" disabled={submitting || !mounted}>
              {submitting ? "登录中…" : "登录"}
            </Button>
          </form>

          <p className="text-muted-foreground text-center text-sm">
            还没有账号？{" "}
            <Button
              nativeButton={false}
              variant="link"
              className="h-auto p-0"
              render={<Link href="/sign-up" />}
            >
              注册
            </Button>
          </p>
        </div>
      </div>
    </section>
  )
}