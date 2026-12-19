import { cn } from "cn"

/**
 * 登录页品牌区（auth-2 版式）。
 *
 * ⛔ 用项目自己的双环 logo（明暗两版 svg），不用 auth-2 样板里的 ReUI 几何
 *    标志。左栏是深色渐变底，`inverse` 时用亮色描边版 logo。
 */
export function AuthLogo({
  className,
  inverse = false,
}: {
  className?: string
  inverse?: boolean
}) {
  return (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={inverse ? "/logo-dark.svg" : "/logo-clear.svg"}
        alt=""
        aria-hidden="true"
        className="size-8 shrink-0 object-contain"
      />
      <span
        className={cn("text-sm font-medium", inverse && "text-slate-100")}
      >
        物资采购中心
      </span>
    </div>
  )
}
