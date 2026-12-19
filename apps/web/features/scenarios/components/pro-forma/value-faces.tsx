import { cn } from "cn"

/** Inputs read blue, the spreadsheet convention for a value you can change. */
export const INPUT_TONE = "text-blue-600 dark:text-blue-400"

/** The dot between meta items; never a typed glyph. */
export function DotSeparator({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-1 shrink-0 rounded-full bg-muted-foreground/40",
        className
      )}
    />
  )
}
