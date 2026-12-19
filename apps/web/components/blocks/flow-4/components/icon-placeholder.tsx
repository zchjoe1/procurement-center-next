/**
 * 临时设计稿 shim：ReUI 官方演示站用多图标库切换占位器，
 * 本仓库只装了 lucide，故按 lucide 名称取真实图标，其余库入参忽略。
 * 仅用于 flow-4 设计稿预览，拍完即删。
 */
import * as LucideIcons from "lucide-react"

type IconPlaceholderProps = {
  lucide?: string
  tabler?: string
  hugeicons?: string
  phosphor?: string
  remixicon?: string
  className?: string
  "aria-hidden"?: boolean | "true" | "false"
}

export function IconPlaceholder({
  lucide,
  className,
  "aria-hidden": ariaHidden,
}: IconPlaceholderProps) {
  const Icon =
    ((lucide ? (LucideIcons as Record<string, unknown>)[lucide] : null) ??
      LucideIcons.Circle) as React.ComponentType<{
      className?: string
      "aria-hidden"?: boolean | "true" | "false"
    }>

  return <Icon className={className} aria-hidden={ariaHidden} />
}
