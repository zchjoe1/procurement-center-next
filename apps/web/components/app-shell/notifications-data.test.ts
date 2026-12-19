import { describe, expect, it } from "vitest"

import { figuresOf } from "@/features/budgets/components/budget-math"
import { LINES as BUDGET_LINES } from "@/features/budgets/components/data"
import { periodsOf, tableOf } from "@/features/cash-flow/components/cashflow"
import { LINES as PNL_LINES, OWNERS } from "@/features/pnl/components/data"
import { CUSTOMERS, INVOICES } from "@/features/receivables/components/data"
import {
  ACTORS,
  EVENTS,
  REFERENCE_DATE,
} from "@/features/transactions/components/data"

import { NAV_GROUPS } from "./data"
import { NOTIFICATIONS, NOW, timeOf } from "./notifications-data"

const byId = (id: string) => NOTIFICATIONS.find((item) => item.id === id)!

// The feed names records the pages show; these hold it to them, so a change
// on a page that breaks a notification fails here, not in front of a buyer.
describe("the notification feed, on Margin's records", () => {
  it("runs on the demo clock Transactions reads", () => {
    expect(NOW).toBe(REFERENCE_DATE)
    expect(NOTIFICATIONS.map((item) => timeOf(item.at))).toEqual([
      "2m ago",
      "14m ago",
      "16m ago",
      "28m ago",
      "42m ago",
      "1h ago",
      "2h ago",
      "3h ago",
      "4h ago",
      "5h ago",
      "Yesterday",
      "Yesterday",
      "1 week ago",
    ])
  })

  it("leads only to pages in the sidebar", () => {
    const routes = NAV_GROUPS.flatMap((group) =>
      group.items.map((item) => item.href)
    )
    for (const item of NOTIFICATIONS) {
      if (item.href) expect(routes).toContain(item.href)
    }
  })

  it("asks Mira to be the second approver Marco's role grant waits for", () => {
    const approval = byId("approval")
    const event = EVENTS.find((item) => item.id === approval.opens?.id)!
    expect(event).toMatchObject({
      actorId: "marco",
      action: "role.grant",
      outcome: "denied",
      environment: "us",
    })
    expect(event.reviewedBy).toBeUndefined()
    expect(event.reason).toContain("second approver from Finance")
    expect(event.resource.name).toBe("us-payment-releaser")
    expect(ACTORS.mira.role).toBe("Head of finance")
    // Sent after the attempt, the same day.
    expect(Date.parse(approval.at)).toBeGreaterThan(Date.parse(event.at))
    expect(approval.at.slice(0, 10)).toBe(event.at.slice(0, 10))
    expect(approval.body).toContain("us-payment-releaser on US Inc")
    expect(approval.body).toContain("second approver from Finance")
  })

  it("tells of Summit Outdoor's payment on INV-8140, today, in full", () => {
    const payment = byId("payment")
    const invoice = INVOICES.find((item) => item.id === payment.opens?.id)!
    expect(CUSTOMERS[invoice.customerId].name).toBe("Summit Outdoor")
    expect(invoice.payments).toEqual([
      expect.objectContaining({ day: "2026-11-04", amount: invoice.amount }),
    ])
    expect(payment.badge).toBe(`$${invoice.amount.toLocaleString("en-US")}.00`)
    expect(payment.body).toBe("Summit Outdoor paid invoice INV-8140.")
  })

  it("mentions the P&L's Paid Search, Leo's line, under his face", () => {
    const mention = byId("mention")
    const line = PNL_LINES.find((item) => item.id === mention.opens?.id)!
    expect(line.label).toBe(mention.link)
    expect(line.section).toBe("marketing")
    const leo = OWNERS.find((owner) => owner.id === line.ownerId)!
    expect(mention.username).toBe(`@${leo.id}`)
    expect(mention.avatar?.src).toBe(leo.avatar)
  })

  it("quotes the Budgets project's forecast against its budget", () => {
    const { budget, forecast } = figuresOf(BUDGET_LINES)
    const share = Math.round((forecast / budget) * 1000) / 10
    const notice = byId("budget")
    expect(notice.progress).toBe(share)
    expect(notice.title).toBe(`Billing Replatform At ${share}%`)
    expect(notice.body).toBe(
      `The forecast is $${forecast.toLocaleString("en-US")} of the $${budget.toLocaleString("en-US")} approved.`
    )
  })

  it("hands over Cash Flow's own quarterly export, at its size", async () => {
    const share = byId("share")
    const csv = tableOf(periodsOf("12m", "quarter"), ",")
    const built = await share.attachment!.build()
    expect(built.body).toBe(csv)
    expect(share.attachment!.size).toBe(`${new Blob([csv]).size} B`)
  })
})
