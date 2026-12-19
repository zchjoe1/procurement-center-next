import { cn } from "cn"

import { Item, ItemMedia } from "@/components/ui/item"

/** 登录页品牌标识：项目自带的采购中心 logo + 名称。 */
export function AuthLogo({ className }: { className?: string }) {
  return (
    <div className={cn("inline-flex items-center gap-2", className)}>
      <Item
        className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center p-2"
        aria-hidden="true"
      >
        <ItemMedia variant="icon" className="size-auto">
          <img
            src="/logo-clear.svg"
            alt=""
            aria-hidden="true"
            className="hidden size-[1.05rem] dark:block"
          />
          <img
            src="/logo-dark.svg"
            alt=""
            aria-hidden="true"
            className="size-[1.05rem] dark:hidden"
          />
        </ItemMedia>
      </Item>

      <span className="text-[0.9375rem] font-medium">物资采购中心</span>
    </div>
  )
}
