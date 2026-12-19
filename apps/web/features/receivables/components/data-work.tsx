import { type ReactNode } from "react"
import {
  SproutIcon,
  ZapIcon,
  PackageIcon,
  HandshakeIcon,
  RocketIcon,
} from "lucide-react"

// ── Work ──

/** What an invoice bills, one of the Dashboard's five plans, under the glyph
 *  its revenue chart gives it; the glyph marks the row in the customer's
 *  tint. */
// prettier-ignore
export const WORK_ICONS = {
  growth:     <SproutIcon aria-hidden="true" />,
  starter:    <ZapIcon aria-hidden="true" />,
  onboarding: <PackageIcon aria-hidden="true" />,
  advisory:   <HandshakeIcon aria-hidden="true" />,
  scale:      <RocketIcon aria-hidden="true" />,
} satisfies Record<string, ReactNode>
export type WorkKind = keyof typeof WORK_ICONS

/** Each plan by the Dashboard catalog's name, and what one unit of it is. */
export const PLAN_WORK: Record<string, { work: WorkKind; unit: string }> = {
  "Growth Plan": { work: "growth", unit: "seat" },
  "Starter Plan": { work: "starter", unit: "seat" },
  "Scale Plan": { work: "scale", unit: "seat" },
  "Onboarding Pack": { work: "onboarding", unit: "team" },
  "Advisory Retainer": { work: "advisory", unit: "day" },
}

/** The plan a description starts with, so an invoice made or edited here
 *  takes its plan's glyph; null when it names none. */
export function workOf(description: string): WorkKind | null {
  const text = description.trim().toLowerCase()
  const plan = Object.keys(PLAN_WORK).find((name) =>
    text.startsWith(name.toLowerCase())
  )
  return plan ? PLAN_WORK[plan].work : null
}
