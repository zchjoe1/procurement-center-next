"use client"

import type { ReactNode } from "react"

import { CursorLight } from "@/components/ui/svgs/cursorLight"
import { Discord } from "@/components/ui/svgs/discord"
import { GoogleCalendar } from "@/components/ui/svgs/googleCalendar"
import { GoogleMeet } from "@/components/ui/svgs/googleMeet"
import { Learnthis } from "@/components/ui/svgs/learnthis"
import { Loom } from "@/components/ui/svgs/loom"
import { Slack } from "@/components/ui/svgs/slack"
import { Stripe } from "@/components/ui/svgs/stripe"
import { Zoom } from "@/components/ui/svgs/zoom"

// ── Types ──

export type ConnectionStatus = "connected" | "review"

export interface ConnectionItem {
  name: string
  description: string
  logo: ReactNode
  status: ConnectionStatus
}

export interface ConnectionSection {
  value: string
  title: string
  description: string
  items: ConnectionItem[]
}

const logoClassName = "size-4"

// ── Data ──

export const connectionSections: ConnectionSection[] = [
  {
    value: "communication",
    title: "Communication",
    description: "Channels and meetings for alerts and team updates.",
    items: [
      {
        name: "Slack",
        description: "Route alerts and approvals to channels.",
        logo: <Slack className={logoClassName} />,
        status: "review",
      },
      {
        name: "Zoom",
        description: "Sync recordings and meeting summaries.",
        logo: <Zoom className={logoClassName} />,
        status: "connected",
      },
      {
        name: "Discord",
        description: "Mirror updates and support escalations.",
        logo: <Discord className={logoClassName} />,
        status: "connected",
      },
    ],
  },
  {
    value: "collaboration",
    title: "Collaboration",
    description: "Async video, dev context, and learning content.",
    items: [
      {
        name: "Loom",
        description: "Attach walkthroughs to tickets and notes.",
        logo: <Loom className={logoClassName} />,
        status: "connected",
      },
      {
        name: "Cursor",
        description: "Link engineering context to active work.",
        logo: <CursorLight className={logoClassName} />,
        status: "review",
      },
      {
        name: "LearnThis",
        description: "Push guides and enable team learning.",
        logo: <Learnthis className={logoClassName} />,
        status: "connected",
      },
    ],
  },
  {
    value: "scheduling",
    title: "Scheduling",
    description: "Calendar, video calls, and billing integrations.",
    items: [
      {
        name: "Google Calendar",
        description: "Create reminders from project changes.",
        logo: <GoogleCalendar className={logoClassName} />,
        status: "connected",
      },
      {
        name: "Google Meet",
        description: "Auto-generate meeting links for events.",
        logo: <GoogleMeet className={logoClassName} />,
        status: "connected",
      },
      {
        name: "Stripe",
        description: "Sync payments and subscription events.",
        logo: <Stripe className={logoClassName} />,
        status: "review",
      },
    ],
  },
]