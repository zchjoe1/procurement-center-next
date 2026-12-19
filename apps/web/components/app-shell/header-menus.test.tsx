import { readFileSync } from "node:fs"

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Toaster } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { periodsOf, tableOf } from "@/features/cash-flow/components/cashflow"

import { NOTIFICATIONS } from "./notifications-data"
import { NotificationsMenu } from "./notifications-menu"
import { useOpenRequest, type OpenRequestKind } from "./open-requests"
import { SearchMenu } from "./search-menu"

const push = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => "/",
}))

const UNREAD = NOTIFICATIONS.filter((notification) => notification.unread)

describe("NotificationsMenu", () => {
  it("names the unread count on the bell", () => {
    render(<NotificationsMenu />)

    expect(
      screen.getByRole("button", {
        name: `Notifications, ${UNREAD.length} unread`,
      })
    ).toBeInTheDocument()
  })

  it("opens the feed with its count and every notification", async () => {
    render(<NotificationsMenu />)
    fireEvent.click(screen.getByRole("button", { name: /^Notifications,/ }))

    expect(await screen.findByText("Notifications")).toBeInTheDocument()
    expect(screen.getByText(String(UNREAD.length))).toBeInTheDocument()
    for (const notification of NOTIFICATIONS) {
      expect(
        screen.getAllByText(notification.title, { exact: false }).length
      ).toBeGreaterThan(0)
    }
    expect(
      screen.getByRole("button", { name: "View All Notifications" })
    ).toBeInTheDocument()
  })

  it("scrolls the feed with no scrollbar and edge fades", async () => {
    render(<NotificationsMenu />)
    fireEvent.click(screen.getByRole("button", { name: /^Notifications,/ }))
    await screen.findByText("Notifications")

    // The fade and the hidden scrollbar are CSS (globals.css), measured in a
    // browser; here, only that the feed's ScrollArea opts in.
    const feed = document.querySelector(
      "[data-slot=popover-content] [data-slot=scroll-area]"
    )
    expect(feed).toHaveClass("scroll-area-fade-y")
  })
})

// 2026-11-16, the developer's request ("поработай над Notifications что бы
// все работало"): every control in the feed does something. A page that
// opens records listens as the pages do (open-requests.ts); here a probe
// stands in for them.
describe("NotificationsMenu: working", () => {
  const opened = vi.fn()

  function PageProbe({ kind }: { kind: OpenRequestKind }) {
    useOpenRequest(kind, (id) => opened(kind, id))
    return null
  }

  beforeEach(() => {
    push.mockClear()
    opened.mockClear()
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  async function renderFeed() {
    const user = userEvent.setup()
    render(
      <>
        <NotificationsMenu />
        <PageProbe kind="pnl-line" />
        <PageProbe kind="entry" />
        <PageProbe kind="invoice" />
        <Toaster />
      </>
    )
    return { user }
  }

  const bell = () => screen.getByRole("button", { name: /^Notifications,/ })

  async function openFeed(user: ReturnType<typeof userEvent.setup>) {
    await user.click(bell())
    return (await screen.findByText("Notifications")).closest(
      "[data-slot=popover-content]"
    ) as HTMLElement
  }

  /** Sonner keeps earlier tests' toasts, so Undo is pressed in a toast's own. */
  async function undoToast(
    user: ReturnType<typeof userEvent.setup>,
    title: string
  ) {
    const toast = (await screen.findAllByText(title))
      .map((node) => node.closest<HTMLElement>("[data-sonner-toast]"))
      .find((node) => node !== null)!
    await user.click(within(toast).getByRole("button", { name: "Undo" }))
  }

  it("reads a notification that is opened, goes to its page and counts one less", async () => {
    const { user } = await renderFeed()
    expect(bell()).toHaveAccessibleName("Notifications, 6 unread")
    const feed = await openFeed(user)

    await user.click(
      within(feed).getByRole("button", { name: /Reconciliation Assigned/ })
    )
    expect(push).toHaveBeenCalledWith("/ledger/suppliers")
    await waitFor(() =>
      expect(
        document.querySelector("[data-slot=popover-content]")
      ).not.toBeInTheDocument()
    )
    expect(bell()).toHaveAccessibleName("Notifications, 5 unread")
  })

  it("opens the record a notification names, on its page", async () => {
    const { user } = await renderFeed()
    const feed = await openFeed(user)

    await user.click(
      within(feed).getByRole("button", { name: /@leo mentioned you in/ })
    )
    expect(push).toHaveBeenCalledWith("/analysis/procurement")
    await waitFor(() =>
      expect(opened).toHaveBeenCalledWith("pnl-line", "paid-search")
    )

    await user.click(bell())
    await user.click(
      await screen.findByRole("button", { name: /Payment Received/ })
    )
    expect(push).toHaveBeenLastCalledWith("/inventory/material")
    await waitFor(() =>
      expect(opened).toHaveBeenCalledWith("invoice", "inv-8140")
    )
    // Each request is opened once, by the page of its kind.
    expect(opened).toHaveBeenCalledTimes(2)
  })

  it("approves a role in place, and Undo puts the buttons back", async () => {
    const { user } = await renderFeed()
    const feed = await openFeed(user)

    await user.click(within(feed).getByRole("button", { name: "Approve" }))
    expect(within(feed).getByText("Approved by you")).toBeVisible()
    expect(within(feed).queryByRole("button", { name: "Approve" })).toBeNull()
    expect(bell()).toHaveAccessibleName("Notifications, 5 unread")
    expect(push).not.toHaveBeenCalled()

    // Undo sits beside the outcome, in the feed, not in a toast.
    expect(screen.queryByText("Role approved")).toBeNull()
    await user.click(within(feed).getByRole("button", { name: "Undo" }))
    expect(within(feed).getByRole("button", { name: "Approve" })).toBeVisible()
    expect(bell()).toHaveAccessibleName("Notifications, 6 unread")
  })

  it("reviews Marco's blocked role grant on Transactions", async () => {
    const { user } = await renderFeed()
    const feed = await openFeed(user)

    await user.click(within(feed).getByRole("button", { name: "Review" }))
    expect(push).toHaveBeenCalledWith("/ledger/suppliers")
    await waitFor(() =>
      expect(opened).toHaveBeenCalledWith("entry", "TXN-8c21d7")
    )
  })

  it("answers an event and an invitation", async () => {
    const { user } = await renderFeed()
    const feed = await openFeed(user)

    await user.click(within(feed).getByRole("button", { name: "Join" }))
    expect(within(feed).getByText("You're going")).toBeVisible()
    const [decline] = within(feed).getAllByRole("button", { name: "Decline" })
    await user.click(decline)
    expect(within(feed).getByText("Declined")).toBeVisible()
    expect(within(feed).queryByRole("button", { name: "Accept" })).toBeNull()
  })

  it("marks all as read, and Undo brings the count back", async () => {
    const { user } = await renderFeed()
    const feed = await openFeed(user)

    await user.click(
      within(feed).getByRole("button", { name: "Mark all as read" })
    )
    expect(bell()).toHaveAccessibleName("Notifications, 0 unread")
    expect(
      within(feed).getByRole("button", { name: "Mark all as read" })
    ).toBeDisabled()
    expect(
      await screen.findByText("6 notifications marked as read")
    ).toBeInTheDocument()

    await undoToast(user, "All caught up")
    expect(bell()).toHaveAccessibleName("Notifications, 6 unread")
  })

  it("downloads the shared file as Cash Flow exports it", async () => {
    const blobs: Blob[] = []
    URL.createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob)
      return "blob:cashflow"
    })
    URL.revokeObjectURL = vi.fn()
    const clicked = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {})
    const { user } = await renderFeed()
    const feed = await openFeed(user)

    await user.click(
      within(feed).getByRole("button", {
        name: "Download cashflow-12m-quarterly.csv",
      })
    )
    await waitFor(() => expect(clicked).toHaveBeenCalledTimes(1))
    expect(await blobs[0].text()).toBe(
      tableOf(periodsOf("12m", "quarter"), ",")
    )
    expect(await screen.findByText("CSV downloaded")).toBeInTheDocument()
    expect(push).not.toHaveBeenCalled()

    // The file's name opens its page.
    await user.click(
      within(feed).getByRole("button", {
        name: "Open cashflow-12m-quarterly.csv",
      })
    )
    expect(push).toHaveBeenCalledWith("/inventory/product")
  })

  it("views them all by day, and the unread on their own tab", async () => {
    const { user } = await renderFeed()
    const feed = await openFeed(user)
    await user.click(
      within(feed).getByRole("button", { name: "View All Notifications" })
    )

    const sheet = await screen.findByRole("dialog", { name: "Notifications" })
    expect(
      within(sheet)
        .getAllByRole("region")
        .map((region) => region.getAttribute("aria-label"))
    ).toEqual(["Today", "Yesterday", "Earlier"])
    for (const notification of NOTIFICATIONS) {
      expect(
        within(sheet).getAllByText(notification.title, { exact: false }).length
      ).toBeGreaterThan(0)
    }

    await user.click(within(sheet).getByRole("tab", { name: /Unread/ }))
    expect(
      within(sheet).queryByText("Bank Feed Connected")
    ).not.toBeInTheDocument()
    expect(within(sheet).getByText("Reconciliation Assigned")).toBeVisible()

    await user.click(
      within(sheet).getByRole("button", { name: "Mark all as read" })
    )
    expect(within(sheet).getByText("You are all caught up")).toBeVisible()

    // Following one from the sheet closes it.
    await user.click(within(sheet).getByRole("tab", { name: "All" }))
    await user.click(
      within(sheet).getByRole("button", { name: /Bank Feed Connected/ })
    )
    expect(push).toHaveBeenCalledWith("/ledger/suppliers")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("drops a request no page took within ten seconds", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    try {
      const { requestOpen } = await import("./open-requests")
      act(() => requestOpen("entry", "TXN-8c21d7"))
      vi.setSystemTime(Date.now() + 11_000)
      render(<PageProbe kind="entry" />)
      await act(async () => {})
      expect(opened).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  // 2026-11-17, the developer's request ("пройдись по всем страницам сделай
  // также во всех Sheets а также в Notifications ... standard font family и
  // standard font size"): the feed and its sheet in Inter at 12px. The
  // block set times, the count and the day titles at 11px, the meta pills,
  // the amount and the buttons at 10px, and a group's initials at 9px.
  it("sets the feed and its sheet at standard sizes", async () => {
    const { user } = await renderFeed()
    const OFF_SCALE =
      '[class*="font-mono"], [class*="text-[9px]"], [class*="text-[10px]"], [class*="text-[11px]"], [class*="text-[0.625rem]"]'
    const feed = await openFeed(user)
    expect(feed.querySelectorAll(OFF_SCALE)).toHaveLength(0)
    // Words in a button at the size whose text is 12px: sm, not xs.
    for (const name of ["Approve", "Review"]) {
      expect(
        within(feed).getByRole("button", { name }).className.split(" ")
      ).toContain("h-6")
    }
    expect(within(feed).getByText("2m ago")).toHaveClass("text-xs")
    expect(within(feed).getByText("$19,560.00")).toHaveClass("text-xs")

    await user.click(
      within(feed).getByRole("button", { name: "View All Notifications" })
    )
    const sheet = await screen.findByRole("dialog", { name: "Notifications" })
    expect(sheet.querySelectorAll(OFF_SCALE)).toHaveLength(0)
    for (const day of within(sheet).getAllByRole("heading", { level: 3 })) {
      expect(day).toHaveClass("text-xs")
    }

    // And the source brings none of them back.
    for (const file of [
      "components/app-shell/notifications-menu.tsx",
      "components/app-shell/nav-user.tsx",
      "components/app-shell/search-menu.tsx",
    ]) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(
        /(?<!-)\bfont-mono\b|text-\[\d+px\]|\btext-(base|lg|xl)\b|size="xs"/
      )
    }
  })
})

describe("SearchMenu", () => {
  it("opens on Cmd+K with the field focused", async () => {
    render(<SearchMenu />)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()

    fireEvent.keyDown(window, { key: "k", metaKey: true })

    expect(await screen.findByRole("dialog")).toBeInTheDocument()
    expect(screen.getByPlaceholderText("输入关键词搜索…")).toHaveFocus()
  })

  it("opens from its button and on Ctrl+K", async () => {
    const { unmount } = render(<SearchMenu />)
    fireEvent.click(screen.getByRole("button", { name: "打开全局搜索" }))
    expect(await screen.findByRole("dialog")).toBeInTheDocument()
    unmount()

    render(<SearchMenu />)
    fireEvent.keyDown(window, { key: "K", ctrlKey: true })
    expect(await screen.findByRole("dialog")).toBeInTheDocument()
  })
})
