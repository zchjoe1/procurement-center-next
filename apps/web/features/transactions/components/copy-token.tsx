import { useEffect, useRef, useState } from "react"
import { cn } from "cn"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"

import { TOAST_ERROR_ICON, UI_ICONS } from "./icons"

const COPIED_MS = 2000

export type CopyFeedbackMessages = {
  failedTitle?: string
  failedDescription?: string
}

/** `navigator.clipboard` 只在安全上下文（HTTPS / localhost）可用；HTTP 内网
 *  入口退回 execCommand，并还原焦点与选区。 */
function legacyCopy(value: string): boolean {
  if (typeof document === "undefined" || typeof document.execCommand !== "function")
    return false
  const area = document.createElement("textarea")
  area.value = value
  area.setAttribute("readonly", "")
  area.style.cssText =
    "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0.01;pointer-events:none"
  const active = document.activeElement as HTMLElement | null
  document.body.appendChild(area)
  area.focus({ preventScroll: true })
  area.select()
  area.setSelectionRange(0, value.length)
  let ok = false
  try {
    ok = document.execCommand("copy")
  } catch {
    ok = false
  }
  area.remove()
  active?.focus?.({ preventScroll: true })
  return ok
}

/** Clipboard write with an inline "copied" state; only a failure toasts. */
export function useCopyFeedback(messages?: CopyFeedbackMessages) {
  const [copied, setCopied] = useState(false)
  const resetTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (resetTimer.current) window.clearTimeout(resetTimer.current)
    }
  }, [])

  function copy(value: string) {
    const markCopied = () => {
      setCopied(true)
      // Frozen demo guard: ?demo=frozen pins the demo, so no timer starts.
      if (document.documentElement.dataset.demo === "frozen") return
      if (resetTimer.current) window.clearTimeout(resetTimer.current)
      resetTimer.current = window.setTimeout(() => setCopied(false), COPIED_MS)
    }
    const failed = () =>
      toast.error(messages?.failedTitle ?? "Copy failed", {
        icon: TOAST_ERROR_ICON,
        description:
          messages?.failedDescription ?? "Clipboard access was blocked.",
      })
    // Clipboard access can be refused (an iframe, an insecure origin), so both
    // paths answer: modern API first, then execCommand fallback (HTTP LAN).
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard?.writeText
    ) {
      navigator.clipboard.writeText(value).then(markCopied, () => {
        if (legacyCopy(value)) markCopied()
        else failed()
      })
      return
    }
    if (legacyCopy(value)) {
      markCopied()
    } else {
      failed()
    }
  }

  return { copied, copy }
}

/** An id with its own copy button; `display` shortens what is shown. It
 *  is 12px, the size of a grid row or a header line; a sheet's facts pass
 *  `text-sm`, their rows' 14px. */
export function CopyToken({
  value,
  label,
  display,
  className,
}: {
  value: string
  label: string
  display?: string
  className?: string
}) {
  const { copied, copy } = useCopyFeedback()

  return (
    <span className={cn("flex min-w-0 items-center gap-1 text-xs", className)}>
      <span
        className="min-w-0 truncate text-foreground tabular-nums"
        title={display ? value : undefined}
      >
        {display ?? value}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="shrink-0"
        aria-label={
          copied
            ? `${label.charAt(0).toUpperCase()}${label.slice(1)} copied`
            : `Copy ${label}`
        }
        onClick={() => copy(value)}
      >
        {copied ? UI_ICONS.check : UI_ICONS.copy}
      </Button>
    </span>
  )
}
