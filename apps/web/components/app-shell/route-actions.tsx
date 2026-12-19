"use client"

import type { ReactNode } from "react"
import { usePathname } from "next/navigation"

/**
 * Header actions that belong to one route.
 *
 * A page puts its actions in the header through the `@actions` parallel route
 * (app/(app)/@actions). Next keeps a slot's last page through client-side
 * navigation when the next URL has no page of its own in it (parallel-routes
 * in Next's docs, "Behavior"), so the Dashboard's Export would follow the user
 * to every other page. Each slot page wraps its actions in this, and they
 * render on their own route only. A full load of another route renders the
 * slot's default.tsx instead.
 */
export function RouteActions({
  href,
  children,
}: {
  href: string
  children: ReactNode
}) {
  return usePathname() === href ? children : null
}
