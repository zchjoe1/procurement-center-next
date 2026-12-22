"use client"

import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  UserIcon,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { Controller, useForm } from "react-hook-form"
import * as z from "zod"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"

import { useMounted } from "@/hooks/use-mounted"
import { HOME_PATH } from "../lib/auth-service"
import { AUTH19_PROVIDERS } from "./data"

const USERNAME_ERROR_ID = "auth-19-username-error"
const PASSWORD_ERROR_ID = "auth-19-password-error"

/** What the form checks before it calls the API. */
const signInSchema = z.object({
  username: z.string().trim().min(1, "请输入账号"),
  password: z.string().min(1, "请输入密码"),
})

type SignInValues = z.infer<typeof signInSchema>

// Auth 19's card, markup and classes as shipped. Margin's changes are content
// and wiring: the title and the fields are the internal account + password,
// and a submit that posts to `/api/auth/login` (the same flow auth-5/8 use).
// The error and the spinner exist only in those states, so the page at rest
// is the block's.
export function SignInCard() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  // 水合前按钮禁用 + method="post" 兜底：原生 GET 会把密码拼进 URL。
  const mounted = useMounted()
  // React Hook Form with the schema's resolver, shadcn's form pattern: it
  // validates on submit and then on every change, and moves focus to the
  // field it refuses.
  const form = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { username: "", password: "" },
  })

  const submit = form.handleSubmit(async ({ username, password }) => {
    setPending(true)
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      })
      const payload = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !payload.ok) {
        form.setError("password", {
          type: "server",
          message: payload.error ?? "登录失败，请稍后重试",
        })
        return
      }
      const next = new URLSearchParams(window.location.search).get("next")
      router.push(next && next.startsWith("/") ? next : HOME_PATH)
      router.refresh()
      return
    } catch {
      form.setError("password", { type: "server", message: "网络错误，请稍后重试" })
      return
    } finally {
      setPending(false)
    }
  })

  return (
    <Card className="w-full max-w-[26rem] overflow-hidden p-0">
      <CardHeader className="px-7 pt-8 pb-5 sm:px-9 sm:pt-9 sm:pb-6">
        <div className="flex flex-col gap-1">
          <CardTitle className="text-2xl font-semibold tracking-tight text-balance">
            登录物资采购中心
          </CardTitle>
          <CardDescription className="text-pretty">
            使用内部账号登录。
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-6 px-7 pb-7 sm:px-9 sm:pb-8">
        <div className="grid gap-3">
          {AUTH19_PROVIDERS.map((provider) => (
            <Button
              key={provider.id}
              type="button"
              variant="outline"
              size="default"
              className="w-full justify-center px-4 [&_svg:not([class*='size-'])]:size-4"
            >
              {provider.logo}
              <span>{provider.label}</span>
            </Button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <Separator className="flex-1" />
          <span className="text-xs text-muted-foreground">或</span>
          <Separator className="flex-1" />
        </div>

        <form
          id="auth-19-form"
          method="post"
          noValidate
          className="flex flex-col gap-5"
          onSubmit={submit}
        >
          <FieldGroup>
            <Controller
              name="username"
              control={form.control}
              render={({ field, fieldState }) => (
                // The attributes are left off at rest, not set false, so the
                // field's markup is the block's until a refusal.
                <Field
                  className="gap-2"
                  data-invalid={fieldState.invalid || undefined}
                >
                  {/* `leading-none` repeats the label primitive's, which reui.io
                      draws (12px); the installed FieldLabel's `leading-snug` would
                      win here and make the field 4.5px taller. */}
                  <FieldLabel
                    htmlFor="auth-19-username"
                    className="leading-none"
                  >
                    账号
                  </FieldLabel>
                  <InputGroup>
                    <InputGroupAddon>
                      <UserIcon aria-hidden="true" className="size-4" />
                    </InputGroupAddon>
                    <InputGroupInput
                      {...field}
                      id="auth-19-username"
                      type="text"
                      autoComplete="username"
                      placeholder="请输入账号"
                      aria-invalid={fieldState.invalid || undefined}
                      aria-describedby={
                        fieldState.invalid ? USERNAME_ERROR_ID : undefined
                      }
                    />
                  </InputGroup>
                  {fieldState.invalid && (
                    <FieldError
                      id={USERNAME_ERROR_ID}
                      errors={[fieldState.error]}
                    />
                  )}
                </Field>
              )}
            />

            <Controller
              name="password"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field
                  className="gap-2"
                  data-invalid={fieldState.invalid || undefined}
                >
                  <FieldLabel
                    htmlFor="auth-19-password"
                    className="leading-none"
                  >
                    密码
                  </FieldLabel>
                  <InputGroup>
                    <InputGroupAddon>
                      <LockIcon aria-hidden="true" className="size-4" />
                    </InputGroupAddon>
                    <InputGroupInput
                      {...field}
                      id="auth-19-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="请输入密码"
                      aria-invalid={fieldState.invalid || undefined}
                      aria-describedby={
                        fieldState.invalid ? PASSWORD_ERROR_ID : undefined
                      }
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
                  {fieldState.invalid && (
                    <FieldError
                      id={PASSWORD_ERROR_ID}
                      errors={[fieldState.error]}
                    />
                  )}
                </Field>
              )}
            />
          </FieldGroup>

          <Button
            type="submit"
            size="default"
            className="w-full"
            disabled={pending || !mounted}
          >
            {pending ? "登录中" : "登录"}
            {pending ? (
              <Spinner data-icon="inline-end" />
            ) : (
              <ArrowRightIcon aria-hidden="true" data-icon="inline-end" />
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
