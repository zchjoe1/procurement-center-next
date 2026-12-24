import type { ReactNode } from "react"

import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"
import { FileText } from "lucide-react"

import { Button } from "@/components/ui/button"
import { SheetClose } from "@/components/ui/sheet"

import { ChangeFigure, PreviewRow } from "./forecast-popover"
import { UI_ICONS } from "./icons"

// ── Shared pieces ──

/** A bare glyph, no wash: -me-2 sets its ink as far in as the title's ink;
 *  each header lifts it to the title's cap line. */
export function CloseButton({ className }: { className?: string }) {
  return (
    <SheetClose
      render={
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="关闭"
          className={cn(
            "-me-1.5 text-muted-foreground hover:bg-transparent hover:text-foreground dark:hover:bg-transparent",
            className
          )}
        />
      }
    >
      {UI_ICONS.close}
    </SheetClose>
  )
}

/** A secondary frame: dense like the grid's own, one spacing step tighter. */
export function FramedSection({
  title,
  hint,
  flush = false,
  children,
}: {
  title: string
  hint: string
  /** A list runs edge to edge; everything else keeps the panel inset. */
  flush?: boolean
  children?: ReactNode
}) {
  return (
    <Frame dense spacing="default" className="min-w-0">
      <FrameHeader className="flex-row items-center">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile size="sm" aria-hidden="true">
            <FileText />
          </IconTile>
          <div className="flex min-w-0 flex-col gap-px">
            <FrameTitle>{title}</FrameTitle>
            <FrameDescription className="text-xs">{hint}</FrameDescription>
          </div>
        </div>
      </FrameHeader>
      {children ? (
        <FramePanel className={flush ? "p-0" : undefined}>
          {children}
        </FramePanel>
      ) : null}
    </Frame>
  )
}

/** "Hours", the old figure struck through, the new one. */
export function ChangeRow({
  label,
  before,
  after,
}: {
  label: string
  before: string
  after: string
}) {
  return (
    <PreviewRow label={label}>
      <ChangeFigure before={before} after={after} />
    </PreviewRow>
  )
}
