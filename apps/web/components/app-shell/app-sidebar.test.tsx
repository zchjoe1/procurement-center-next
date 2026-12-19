import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { SidebarProvider } from "@/components/ui/sidebar"

import { AppSidebar } from "./app-sidebar"

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}))

describe("AppSidebar", () => {
  // The foot sits at the bottom by its own height, so on a slow device it
  // stepped up as the account button's photo and name arrived. It shows
  // once the marker that ends it is in the document.
  it("holds its foot until the account button is whole", () => {
    render(
      <SidebarProvider>
        <AppSidebar />
      </SidebarProvider>
    )

    const foot = screen
      .getByRole("button", { name: "Open user menu" })
      .closest("[data-slot=sidebar-footer]") as HTMLElement
    expect(foot.className).toContain(
      "[&:not(:has(>[data-footer-end]))]:invisible"
    )
    expect(foot.lastElementChild).toHaveAttribute("data-footer-end")
    expect(foot.lastElementChild).toHaveAttribute("hidden")
  })

  it("mounts the full and rail copies with the edge handle and hides the inactive copy", () => {
    render(
      <SidebarProvider>
        <AppSidebar role="admin" />
      </SidebarProvider>
    )

    const fold = document.querySelector(
      "[data-slot=sidebar-fold]"
    ) as HTMLElement
    const full = document.querySelector('[data-tree="full"]') as HTMLElement
    const rail = document.querySelector('[data-tree="rail"]') as HTMLElement

    expect(fold).toHaveAttribute("data-fold", "open")
    expect(full).not.toHaveAttribute("inert")
    expect(full).not.toHaveAttribute("aria-hidden")
    expect(rail).toHaveAttribute("inert")
    expect(rail).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByRole("button", { name: "收起侧栏" })).toBeInTheDocument()
    // Both copies keep our logo link and role-filtered navigation.
    for (const copy of [full, rail]) {
      expect(copy.querySelector('a[href="/"]')).toBeTruthy()
      expect(copy.textContent).toContain("用户审批")
    }
  })

  it("toggles from the edge handle, swaps the inert copy, and persists the state cookie", async () => {
    document.cookie = "sidebar_state=true; path=/"
    render(
      <SidebarProvider>
        <AppSidebar />
      </SidebarProvider>
    )

    const fold = document.querySelector(
      "[data-slot=sidebar-fold]"
    ) as HTMLElement
    const full = document.querySelector('[data-tree="full"]') as HTMLElement
    const rail = document.querySelector('[data-tree="rail"]') as HTMLElement

    fireEvent.click(screen.getByRole("button", { name: "收起侧栏" }))
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "展开侧栏" })).toBeInTheDocument()
      expect(fold).toHaveAttribute("data-fold", "collapsed")
      expect(fold).toHaveAttribute("data-state", "collapsed")
      expect(full).toHaveAttribute("inert")
      expect(rail).not.toHaveAttribute("inert")
      expect(rail).not.toHaveAttribute("aria-hidden")
      expect(document.cookie).toContain("sidebar_state=false")
    })

    fireEvent.click(screen.getByRole("button", { name: "展开侧栏" }))
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "收起侧栏" })).toBeInTheDocument()
      expect(fold).toHaveAttribute("data-fold", "open")
      expect(full).not.toHaveAttribute("inert")
      expect(rail).toHaveAttribute("inert")
      expect(document.cookie).toContain("sidebar_state=true")
    })
  })

  it("starts collapsed from the saved state and still toggles with Ctrl/B", async () => {
    render(
      <SidebarProvider defaultOpen={false}>
        <AppSidebar />
      </SidebarProvider>
    )

    const fold = document.querySelector(
      "[data-slot=sidebar-fold]"
    ) as HTMLElement
    expect(fold).toHaveAttribute("data-fold", "collapsed")
    const full = document.querySelector('[data-tree="full"]') as HTMLElement
    expect(full).toHaveAttribute("inert")
    expect(screen.getByRole("button", { name: "展开侧栏" })).toBeInTheDocument()

    fireEvent.keyDown(window, { key: "b", ctrlKey: true })
    await waitFor(() => {
      expect(fold).toHaveAttribute("data-fold", "open")
      expect(full).not.toHaveAttribute("inert")
    })
  })
})
