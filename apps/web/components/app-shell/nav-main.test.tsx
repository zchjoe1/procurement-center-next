import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { SidebarProvider } from "@/components/ui/sidebar"

import { NavMain } from "./nav-main"

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}))

function renderNav(role?: string | null) {
  return render(
    <SidebarProvider>
      <NavMain role={role} />
    </SidebarProvider>
  )
}

describe("NavMain role filtering", () => {
  it("hides the admin-only pages from viewers and anonymous users", () => {
    for (const role of [null, "viewer"]) {
      const view = renderNav(role)
      expect(screen.queryByText("用户审批")).toBeNull()
      // 系统设置整个页面归 admin：入口也不给普通用户看到。
      expect(screen.queryByText("系统设置")).toBeNull()
      view.unmount()
    }
  })

  it("shows the admin-only pages to admins", () => {
    renderNav("admin")
    expect(screen.getByText("用户审批")).toBeTruthy()
    expect(screen.getByText("系统设置")).toBeTruthy()
  })
})
