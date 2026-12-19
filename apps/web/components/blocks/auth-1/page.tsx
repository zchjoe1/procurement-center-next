import type { ReactNode } from "react"

import { Auth } from "./components/auth"
import { AuthGridBackground } from "./components/auth-grid-background"

/** 登录 / 注册共用的画布：动态网格背景 + 居中内容。 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background relative flex min-h-svh w-full items-center justify-center overflow-hidden px-4 py-6 sm:px-8 sm:py-10 lg:px-10">
      <AuthGridBackground cellSize={40} />
      <div className="relative z-10 flex w-full items-center justify-center">
        {children}
      </div>
    </div>
  )
}

export function Page() {
  return (
    <AuthShell>
      <Auth />
    </AuthShell>
  )
}