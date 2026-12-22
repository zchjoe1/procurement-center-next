"use client"

import { Frame, FramePanel } from "@/components/reui/frame"
import { cn } from "cn"

import { Item, ItemMedia } from "@/components/ui/item"

import { type CardData } from "./data"

/** ReUI stats-12 原版卡片结构；标准明细有四格，所以栅格由 3 列改 4 列。 */
export function Stats({ cards }: { cards: CardData[] }) {
  return (
    <div className="@container w-full grow">
      {/* 手机窄屏 2×2（原单列四张竖排）；@2xl 起仍两列、@3xl 四列，桌面不变。 */}
      <div className="mx-auto grid grow grid-cols-2 gap-3 @2xl:gap-5 @2xl:grid-cols-2 @3xl:grid-cols-4">
        {cards.map((card, i) => (
          <Frame key={i}>
            <FramePanel className="flex flex-col items-start gap-6">
              <Item
                className={cn(
                  "border-background bg-muted flex size-10.5 items-center justify-center border-2 p-0 shadow-[0_1px_3px_0_rgba(0,0,0,0.14)] dark:border [&_svg]:size-5",
                  card.iconBg
                )}
              >
                <ItemMedia variant="icon" className="size-auto">
                  {card.icon}
                </ItemMedia>
              </Item>

              <div className="space-y-0.5">
                <div className="text-foreground text-2xl leading-none font-bold">
                  {card.value}
                </div>
                <div className="text-muted-foreground text-sm font-medium">
                  {card.label}
                </div>
              </div>

              {card.info}
            </FramePanel>
          </Frame>
        ))}
      </div>
    </div>
  )
}
