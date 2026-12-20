import { readFileSync } from "node:fs"

import { render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { SidebarProvider } from "@/components/ui/sidebar"

import { AppHeader } from "./app-header"

vi.mock("next/navigation", () => ({
  usePathname: () => "/ledger/suppliers",
  useSearchParams: () => new URLSearchParams(),
  // The bell's feed navigates; nothing here follows a notification.
  useRouter: () => ({ push: () => {} }),
}))

function renderHeader() {
  return render(
    <SidebarProvider>
      <AppHeader />
    </SidebarProvider>
  )
}

describe("AppHeader", () => {
  it("ends with search and notifications only", () => {
    renderHeader()

    const search = screen.getByRole("button", { name: "打开全局搜索" })
    const actions = search.parentElement as HTMLElement
    const controls = [...actions.children].filter(
      (child) => !child.classList.contains("sr-only")
    )

    expect(
      controls.map(
        (child) =>
          child.getAttribute("aria-label") ?? child.getAttribute("data-slot")
      )
    ).toEqual(["打开全局搜索", expect.stringMatching(/^Notifications, \d+ unread$/)])
    expect(
      within(actions).queryByRole("button", { name: "Settings" })
    ).not.toBeInTheDocument()
  })

  it("has no sidebar trigger in the header; the rail handle toggles it", () => {
    renderHeader()

    expect(
      screen.queryByRole("button", { name: /Toggle sidebar/i })
    ).not.toBeInTheDocument()
  })

  it("puts the page's actions before search, outside the icon group", () => {
    render(
      <SidebarProvider>
        <AppHeader actions={<button type="button">Export invoices</button>} />
      </SidebarProvider>
    )

    const exportButton = screen.getByRole("button", { name: "Export invoices" })
    const search = screen.getByRole("button", { name: "打开全局搜索" })
    expect(
      exportButton.compareDocumentPosition(search) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    // The icon group mutes its buttons' icons; a page's buttons keep theirs.
    expect(search.parentElement).not.toContainElement(exportButton)
  })

  // The group is placed by its own width, so it waits for its last node: a
  // slow device painted a page's actions before search had arrived, and they
  // moved left when it did.
  it("holds the right-hand group until it is whole", () => {
    render(
      <SidebarProvider>
        <AppHeader actions={<button type="button">Export invoices</button>} />
      </SidebarProvider>
    )

    const group = screen.getByRole("button", { name: "Export invoices" })
      .parentElement as HTMLElement
    expect(group.className).toContain(
      "[&:not(:has(>[data-header-end]))]:invisible"
    )
    const end = group.lastElementChild
    expect(end).toHaveAttribute("data-header-end")
    expect(end).toHaveAttribute("hidden")
  })

  it("names the section and the page in the breadcrumb", () => {
    renderHeader()

    const trail = screen.getByRole("navigation", { name: "breadcrumb" })
    expect(within(trail).getByText("管理")).toBeInTheDocument()
    expect(within(trail).getByText("供应商管理")).toHaveAttribute(
      "aria-current",
      "page"
    )
  })

  it("sets the breadcrumb at the sidebar's 13px", () => {
    renderHeader()

    // jsdom computes no Tailwind, so read the marker and the rule:
    // globals.css makes text-xs 13px on a 19.5px line for the list.
    const list = within(
      screen.getByRole("navigation", { name: "breadcrumb" })
    ).getByRole("list")
    expect(list).toHaveAttribute("data-slot", "breadcrumb-list")
    expect(list).toHaveAttribute("data-header-breadcrumb")
    expect(list).toHaveClass("text-xs/relaxed")
    const rule = readFileSync("app/globals.css", "utf8").match(
      /\[data-header-breadcrumb\][^{]*\{([^}]*)\}/
    )?.[1]
    expect(rule).toContain("--text-xs: 0.8125rem;")
    expect(rule).toContain("--leading-relaxed: 1.5;")
    expect(
      list.querySelectorAll('[class*="text-sm"], [class*="text-["]')
    ).toHaveLength(0)
  })
})
