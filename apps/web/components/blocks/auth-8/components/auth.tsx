import { Button } from "@/components/ui/button"

import { AnimatedBackground } from "./animated-background"
import { AuthLogo } from "./auth-logo"
import { LoginForm } from "./login-form"

export function Auth() {
  return (
    <div className="relative flex min-h-dvh w-full flex-col">
      <AnimatedBackground />

      {/* Header */}
      <header className="relative z-20 flex w-full items-center justify-between px-6 py-5 sm:px-10">
        <AuthLogo />
        <div className="bg-background/55 ring-border/30 text-muted-foreground flex items-center gap-2 rounded-full px-4 py-1.5 text-sm shadow-xs ring-1 shadow-black/5 backdrop-blur-md">
          <span className="text-foreground hidden sm:inline">还没有账号？</span>
          <Button
            type="button"
            variant="link"
            className="h-auto p-0 text-sm font-medium"
          >
            立即注册
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-6 pb-12 sm:px-10">
        <div className="flex w-full max-w-md flex-col items-center gap-6">
          <LoginForm />
          <p className="text-foreground max-w-sm text-center text-xs font-medium text-balance">
            物资采购中心 · 内部系统
          </p>
        </div>
      </main>
    </div>
  )
}