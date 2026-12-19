import { cn } from "cn"

import { Logo } from "@/components/app-shell/logo"

/**
 * 登录页左上角的品牌区。
 *
 * ⛔ 用项目自己的双环 logo（`components/app-shell/logo.tsx`，自带明暗切换），
 *    不用 auth-5 样板里的 ReUI 几何标志。
 */
export function AuthLogo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <Logo className="size-9" />
      <span className="text-sm font-medium">物资采购中心</span>
    </div>
  )
}
