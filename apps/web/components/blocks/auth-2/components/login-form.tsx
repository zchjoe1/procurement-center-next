import { type ComponentProps } from "react"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { AUTH2_FOOTER_LINKS } from "./data"
import { EyeOffIcon, EyeIcon } from "lucide-react"

type FormSubmitHandler = NonNullable<ComponentProps<"form">["onSubmit"]>
type FormSubmitEvent = Parameters<FormSubmitHandler>[0]

/**
 * 登录表单（借 auth-2 的分屏版式）。
 *
 * 与样板 auth-2 的差异，全部是内容适配，布局 className 一处未动：
 * · 原标题「Welcome back」换成中文登录；
 * · OAuth（Google/Apple/GitHub）整段删掉 —— 没有对应后端，留着是死按钮；
 * · 提交走 `/api/auth/login`（auth-5 已接好的同一套），错误与提交态经
 *   `error` / `submitting` 由上层传入。
 */
export function LoginForm({
  showPassword,
  onTogglePassword,
  onSubmit,
  error,
  submitting,
}: {
  showPassword: boolean
  onTogglePassword: () => void
  onSubmit: (event: FormSubmitEvent) => void
  error: string
  submitting: boolean
}) {
  return (
    <section className="bg-background flex min-w-0 flex-col px-6 pt-6 pb-3 sm:px-8 sm:pt-8 sm:pb-4 lg:min-h-svh lg:px-12 lg:pt-6 lg:pb-3">
      <div className="mx-auto flex w-full max-w-[38rem] flex-1 flex-col">
        <div className="flex flex-1 flex-col justify-center py-8">
          <div className="mx-auto flex w-full max-w-[26rem] flex-col gap-6">
            <div className="flex flex-col items-center gap-2 text-center">
              <div className="flex flex-col gap-1">
                <h2 className="text-xl font-semibold tracking-tight">
                  登录物资采购中心
                </h2>
                <p className="text-muted-foreground text-sm text-pretty">
                  使用内部账号登录。
                </p>
              </div>
            </div>

            <form className="flex flex-col gap-4" onSubmit={onSubmit}>
              <FieldGroup className="gap-3.5">
                <Field className="gap-2">
                  <FieldLabel htmlFor="auth-2-identifier">账号</FieldLabel>
                  <Input
                    id="auth-2-identifier"
                    name="username"
                    type="text"
                    autoComplete="username"
                    placeholder="请输入账号"
                    required
                    className="bg-background"
                  />
                </Field>

                <Field className="gap-2">
                  <div className="flex items-center justify-between gap-3">
                    <FieldLabel htmlFor="auth-2-password">密码</FieldLabel>
                    <Button
                      type="button"
                      variant="link"
                      className="text-muted-foreground h-auto cursor-pointer p-0 text-xs font-normal"
                    >
                      忘记密码？
                    </Button>
                  </div>

                  <InputGroup className="bg-background w-full">
                    <InputGroupInput
                      id="auth-2-password"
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
                        onClick={onTogglePassword}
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

            <p className="text-muted-foreground text-center text-sm">
              还没有账号？{" "}
              <Button
                type="button"
                variant="link"
                className="h-auto cursor-pointer p-0"
              >
                立即注册
              </Button>
            </p>
          </div>
        </div>

        <footer className="text-muted-foreground mx-auto flex max-w-[38rem] shrink-0 flex-col items-center justify-center gap-3 text-center text-xs leading-6 text-pretty sm:flex-row sm:gap-4">
          <p>&copy; 2026 物资采购中心</p>
          <nav aria-label="登录页页脚链接">
            <ul className="flex items-center justify-center gap-4">
              {AUTH2_FOOTER_LINKS.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    className="hover:text-primary transition-colors hover:underline hover:underline-offset-4"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </footer>
      </div>
    </section>
  )
}
