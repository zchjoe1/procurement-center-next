import { cn } from "cn"

/**
 * 登录页品牌区（auth-8 版式）。
 *
 * ⛔ 用项目自己的双环 logo，不用 auth-8 样板里的 ReUI 几何标志。
 *    本页是柔和浅色背景，用浅色版 svg。
 */
export function AuthLogo({ className }: { className?: string }) {
  return (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo-clear.svg"
        alt=""
        aria-hidden="true"
        className="size-8 shrink-0 object-contain"
      />
      <span className="text-sm font-medium">物资采购中心</span>
    </div>
  )
}
