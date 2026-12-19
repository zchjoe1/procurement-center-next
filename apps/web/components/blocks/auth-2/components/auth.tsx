"use client"

import { useEffect, useMemo, useState, type ComponentProps } from "react"
import { useRouter } from "next/navigation"
import { cn } from "cn"
import Autoplay from "embla-carousel-autoplay"
import { motion, useReducedMotion } from "motion/react"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import { Card, CardContent } from "@/components/ui/card"
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel"
import { Item, ItemMedia } from "@/components/ui/item"
import { AuthLogo } from "./auth-logo"
import { AUTH2_TESTIMONIALS } from "./data"
import { GradientBackground } from "./gradient-background"
import { LoginForm } from "./login-form"

type FormSubmitHandler = NonNullable<ComponentProps<"form">["onSubmit"]>
type FormSubmitEvent = Parameters<FormSubmitHandler>[0]

function TestimonialCarousel() {
  const [api, setApi] = useState<CarouselApi>()
  const [selectedSnap, setSelectedSnap] = useState(0)
  const shouldReduceMotion = useReducedMotion()
  const plugins = useMemo(
    () => [
      Autoplay({
        delay: 9200,
        stopOnInteraction: false,
        stopOnMouseEnter: true,
      }),
    ],
    []
  )

  useEffect(() => {
    if (!api) return

    function updateSnaps(carouselApi: CarouselApi) {
      if (!carouselApi) return

      setSelectedSnap(carouselApi.selectedScrollSnap())
    }

    updateSnaps(api)
    api.on("select", updateSnaps)
    api.on("reInit", updateSnaps)

    return () => {
      api.off("select", updateSnaps)
      api.off("reInit", updateSnaps)
    }
  }, [api])

  return (
    <Carousel
      setApi={setApi}
      plugins={plugins}
      opts={{
        align: "center",
        loop: true,
      }}
      className="mx-auto w-full"
      aria-label="用户引述轮播"
    >
      <CarouselContent className="-ml-3 py-1.5">
        {AUTH2_TESTIMONIALS.map((testimonial, index) => {
          const isActive = index === selectedSnap

          return (
            <CarouselItem
              key={testimonial.id}
              className="flex basis-[90%] items-center pl-3 sm:basis-[56%] lg:basis-[43%]"
            >
              <motion.div
                className="h-full w-full origin-center"
                initial={false}
                animate={
                  shouldReduceMotion
                    ? {
                        opacity: isActive ? 1 : 0.72,
                      }
                    : {
                        opacity: isActive ? 1 : 0.66,
                        scale: isActive ? 1 : 0.9,
                        y: isActive ? 0 : 3,
                      }
                }
                transition={{
                  type: "spring",
                  stiffness: 180,
                  damping: 30,
                  mass: 0.9,
                }}
              >
                <Card
                  size="sm"
                  className={cn(
                    "relative min-h-64 transition-colors duration-300 ease-out",
                    isActive
                      ? "bg-card text-card-foreground ring-1 ring-white/20"
                      : "bg-card/45 text-card-foreground/75 ring-1 ring-white/10 backdrop-blur-sm"
                  )}
                  data-active={isActive}
                >
                  <svg
                    viewBox="0 0 48 48"
                    className="text-muted-foreground/10 pointer-events-none absolute right-5 bottom-5 size-8"
                    aria-hidden="true"
                  >
                    <path
                      className="opacity-40"
                      fill="currentColor"
                      d="M17.1 8.5c5.4 0 9.8 4.4 9.8 9.8 0 7.6-5.6 14.1-15.5 18.1l-2.9-4.7c5.3-2.5 8.8-5.3 10-8.6h-1.4a7.3 7.3 0 1 1 0-14.6Zm23.1 0c5.4 0 9.8 4.4 9.8 9.8 0 7.6-5.6 14.1-15.5 18.1l-2.9-4.7c5.3-2.5 8.8-5.3 10-8.6h-1.4a7.3 7.3 0 1 1 0-14.6Z"
                    />
                    <path
                      fill="none"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2.25"
                      d="M17.2 15.4c-3.5 0-6.3 2.8-6.3 6.3 0 3.4 2.7 6.2 6.1 6.3m23.2-12.6c-3.5 0-6.3 2.8-6.3 6.3 0 3.4 2.7 6.2 6.1 6.3"
                    />
                    <path
                      fill="none"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.5"
                      d="M19.6 30.8c-1.7 2.4-4.3 4.5-7.8 6.1m30.9-6.1c-1.7 2.4-4.3 4.5-7.8 6.1"
                    />
                  </svg>

                  <CardContent className="relative z-10 flex min-h-0 flex-1 flex-col justify-between gap-5 p-5">
                    <blockquote className="flex flex-col gap-2 text-[0.8125rem] leading-5 text-pretty">
                      {testimonial.quote.map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                      ))}
                    </blockquote>

                    <div className="flex items-center gap-2.5">
                      <Avatar className="size-8">
                        {testimonial.avatar ? (
                          <AvatarImage
                            src={testimonial.avatar}
                            alt={testimonial.name}
                          />
                        ) : null}
                        <AvatarFallback>{testimonial.initials}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {testimonial.name}
                        </p>
                        <p className="text-muted-foreground truncate text-xs">
                          {testimonial.role} · {testimonial.company}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            </CarouselItem>
          )
        })}
      </CarouselContent>

      <div className="mt-4 flex items-center justify-center gap-1.5">
        {AUTH2_TESTIMONIALS.map((testimonial, index) => (
          <button
            key={testimonial.id}
            type="button"
            aria-label={`跳到第 ${index + 1} 条引述`}
            aria-current={index === selectedSnap ? "true" : undefined}
            onClick={() => api?.scrollTo(index)}
            className="size-1.5 rounded-full bg-white/35 transition-colors hover:bg-white/55 focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 focus-visible:outline-none data-[active=true]:bg-white data-[active=true]:ring-2 data-[active=true]:ring-white/25"
            data-active={index === selectedSnap}
          />
        ))}
      </div>
    </Carousel>
  )
}

function ProofPanel() {
  return (
    <aside className="relative flex min-h-64 overflow-hidden pt-9 pb-8 sm:min-h-72 sm:pt-12 sm:pb-10 lg:min-h-svh lg:pt-28 lg:pb-8">
      <GradientBackground />

      <div className="relative z-10 flex w-full flex-1 flex-col justify-center gap-0 lg:justify-start lg:gap-8">
        <header className="flex shrink-0 flex-col items-center gap-4 px-6 text-center text-slate-50 sm:px-10 lg:gap-6 lg:px-14">
          <AuthLogo inverse />
          <div className="flex max-w-2xl flex-col items-center gap-3.5">
            <h1 className="text-2xl leading-tight font-semibold text-balance text-slate-50 sm:text-3xl lg:text-[2.75rem]">
              采购与检测，{" "}
              <span className="bg-gradient-to-r from-orange-400 via-pink-400 to-violet-400 bg-clip-text text-transparent">
                一处看清
              </span>
              。
            </h1>
            <p className="max-w-xl text-xs leading-5 text-pretty text-slate-300 sm:text-sm lg:max-w-2xl lg:text-base lg:leading-6">
              <span className="block sm:whitespace-nowrap">
                覆盖采购分析、质量检测、合同发票与标准知识库。
              </span>
            </p>
          </div>
        </header>

        <div className="hidden py-1 sm:py-2 lg:block">
          <TestimonialCarousel />
        </div>
      </div>
    </aside>
  )
}

export function Auth() {
  const router = useRouter()
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)

  /** 提交走 `/api/auth/login`（auth-5 已接好的同一套），成功后按 `?next=` 跳转。 */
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
    <div className="bg-background w-full lg:grid lg:min-h-svh lg:grid-cols-[minmax(0,1fr)_640px]">
      {/* Proof */}
      <ProofPanel />

      {/* Form */}
      <LoginForm
        showPassword={showPassword}
        onTogglePassword={() => setShowPassword((current) => !current)}
        onSubmit={handleSubmit}
        error={error}
        submitting={submitting}
      />
    </div>
  )
}