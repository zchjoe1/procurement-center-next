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
import { Separator } from "@/components/ui/separator"
import { EyeIcon, EyeOffIcon } from "lucide-react"

import { AuthLogo } from "./auth-logo"
import { AUTH6_PROVIDERS } from "./data"

type FormSubmitHandler = NonNullable<ComponentProps<"form">["onSubmit"]>
type FormSubmitEvent = Parameters<FormSubmitHandler>[0]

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
    <section className="flex min-w-0 flex-col px-6 py-6 sm:px-8 sm:py-8 lg:min-h-svh lg:px-12 lg:py-8">
      {/* Heading */}
      <div className="mx-auto flex w-full max-w-[35rem] flex-1 flex-col">
        <div className="mt-6 flex justify-center lg:mt-12">
          <AuthLogo />
        </div>

        <div className="flex flex-1 flex-col justify-center py-10">
          <div className="mx-auto flex w-full max-w-[22.5rem] flex-col gap-7">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex flex-col gap-1">
                <h1 className="text-xl font-semibold tracking-tight">
                  登录物资采购中心
                </h1>
              </div>
            </div>

            <form className="flex flex-col gap-4" onSubmit={onSubmit}>
              <FieldGroup className="gap-3.5">
                <Field className="gap-2">
                  <FieldLabel htmlFor="auth-6-identifier">
                    用户名
                  </FieldLabel>
                  <Input
                    id="auth-6-identifier"
                    name="username"
                    type="text"
                    autoComplete="username"
                    placeholder="请输入用户名"
                    className="bg-background"
                  />
                </Field>

                <Field className="gap-2">
                  <div className="flex items-center justify-between gap-3">
                    <FieldLabel htmlFor="auth-6-password">密码</FieldLabel>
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
                      id="auth-6-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="请输入密码"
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
                <p
                  role="alert"
                  className="text-destructive text-sm text-center"
                >
                  {error}
                </p>
              ) : null}

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "登录中…" : "登录"}
              </Button>
            </form>

            <div className="flex items-center gap-3">
              <Separator className="flex-1" />
              <span className="text-muted-foreground text-xs">
                或使用以下方式
              </span>
              <Separator className="flex-1" />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {AUTH6_PROVIDERS.map((provider) => (
                <Button
                  key={provider.id}
                  type="button"
                  variant="outline"
                  className="w-full"
                >
                  {provider.logo}
                  {provider.label}
                </Button>
              ))}
            </div>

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
          </div>
        </div>

        <div className="text-muted-foreground mx-auto max-w-[35rem] text-center text-xs leading-6 text-pretty lg:whitespace-nowrap">
          继续即表示您同意{" "}
          <Button
            type="button"
            variant="link"
            className="text-foreground hover:text-primary h-auto cursor-pointer p-0 text-xs whitespace-nowrap underline underline-offset-4"
          >
            服务条款
          </Button>{" "}
          和{" "}
          <Button
            type="button"
            variant="link"
            className="text-foreground hover:text-primary h-auto cursor-pointer p-0 text-xs whitespace-nowrap underline underline-offset-4"
          >
            隐私政策
          </Button>
          .
        </div>
      </div>
    </section>
  )
}