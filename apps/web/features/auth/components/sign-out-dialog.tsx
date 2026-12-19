"use client"

import { useState } from "react"
import { LogOutIcon } from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Spinner } from "@/components/ui/spinner"

import { leaveForSignIn, signOut } from "../lib/auth-service"

// The account menu's Sign Out asks first. Strata's dialog, copy and markup, on
// Margin's installed alert-dialog primitive as the CLI ships it for base-mira.
export function SignOutDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [pending, setPending] = useState(false)

  async function confirm() {
    setPending(true)
    await signOut()
    leaveForSignIn()
  }

  return (
    <AlertDialog
      open={open}
      // Once the request is out, the dialog stays until the page leaves.
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          {/* The Dashboard's raised icon tile (its KPI panels' IconContainer):
              the media's own bg-muted and rounded-md, with the tile's 2px
              border in the background colour (1px in dark), its shadow and
              its accent-foreground glyph. The media keeps its 32px box and
              16px glyph, where the Dashboard's tile is 36px. */}
          <AlertDialogMedia className="border-2 border-background shadow-[0_1px_3px_0_rgba(0,0,0,0.14)] dark:border [&_svg]:text-accent-foreground">
            <LogOutIcon aria-hidden="true" />
          </AlertDialogMedia>
          <AlertDialogTitle>Sign out?</AlertDialogTitle>
          <AlertDialogDescription>
            You will need to sign in again to reach your workspaces.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="default" disabled={pending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            size="default"
            disabled={pending}
            onClick={() => void confirm()}
          >
            {pending ? <Spinner data-icon="inline-start" /> : null}
            Sign out
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
