import { cn } from "cn"

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"

/** The block's compact empty state: a title and a line, no illustration,
 *  since a short side panel has no room for one. */
export function PanelEmpty({
  title,
  description,
  className,
}: {
  title: string
  description: string
  className?: string
}) {
  return (
    <div className={cn("flex w-full items-center justify-center", className)}>
      {/* Chrome stripped: this sits inside a frame panel, not on its own card. */}
      <Empty className="max-w-sm flex-none gap-5 border-0 bg-transparent p-0 text-foreground">
        <EmptyHeader className="items-center gap-4 text-center">
          <EmptyTitle>{title}</EmptyTitle>
          <EmptyDescription className="max-w-72">
            {description}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </div>
  )
}
