import { useRef, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import { UI_ICONS } from "./icons"

/** The summary header's trailing menu. Outline, since a ghost trigger's
 * hover melts into the header band. */
export function HeaderMenu({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <DropdownMenu
      // A pointer pick leaves focus in the closing menu; it goes back to the
      // trigger unless the pick moved it on (to a stop, a dialog).
      onOpenChangeComplete={(open) => {
        const active = document.activeElement
        if (
          !open &&
          (active === document.body ||
            active?.closest("[data-slot=dropdown-menu-content]"))
        )
          trigger.current?.focus()
      }}
    >
      <DropdownMenuTrigger
        render={
          <Button
            ref={trigger}
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={label}
          />
        }
      >
        {UI_ICONS.more}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
