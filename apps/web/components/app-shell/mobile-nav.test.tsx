import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { SidebarProvider } from "@/components/ui/sidebar"

import { MobileNav } from "./mobile-nav"

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: () => {} }),
}))

function panel() {
  return document.getElementById("app-mobile-navigation") as HTMLElement
}

describe("MobileNav", () => {
  it("filters admin-only links for ordinary users and keeps all for admin", () => {
    const view = render(<MobileNav />)
    expect(panel().querySelectorAll("a")).toHaveLength(9)
    expect(screen.queryByRole("link", { name: /系统设置|用户审批/ })).toBeNull()

    view.rerender(<MobileNav role="admin" />)
    expect(panel().querySelectorAll("a")).toHaveLength(11)
    expect(panel().textContent).toContain("系统设置")
    expect(panel().textContent).toContain("用户审批")
  })

  it("opens the panel, exposes aria state, and closes on Escape", async () => {
    render(<MobileNav role="admin" />)
    const toggle = document.querySelector(
      "[data-mobile-nav-toggle]"
    ) as HTMLButtonElement

    expect(toggle).toHaveAttribute("aria-expanded", "false")
    expect(toggle).toHaveAttribute("aria-controls", "app-mobile-navigation")
    expect(panel()).toHaveAttribute("inert")
    expect(panel()).toHaveAttribute("aria-hidden", "true")

    fireEvent.click(toggle)
    await waitFor(() => {
      expect(toggle).toHaveAttribute("aria-expanded", "true")
      expect(toggle).toHaveAccessibleName("关闭导航")
      expect(panel()).not.toHaveAttribute("inert")
      expect(panel()).toHaveAttribute("aria-hidden", "false")
    })

    fireEvent.keyDown(document, { key: "Escape" })
    await waitFor(() => {
      expect(toggle).toHaveAttribute("aria-expanded", "false")
      expect(panel()).toHaveAttribute("inert")
    })
    expect(toggle).toHaveFocus()
  })

  it("底栏账号可点开菜单：只留个人资料/偏好设置/修改密码，点个人资料打开弹窗", async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          user: { id: 1, username: "admin", name: "管理员", role: "admin", status: "active" },
        }),
        { status: 200 }
      )
    )
    render(
      <SidebarProvider>
        <MobileNav
          role="admin"
          user={{ name: "管理员", username: "admin", role: "admin" }}
        />
      </SidebarProvider>
    )
    fireEvent.click(
      document.querySelector("[data-mobile-nav-toggle]") as HTMLButtonElement
    )
    await waitFor(() => expect(panel()).not.toHaveAttribute("inert"))

    await user.click(screen.getByRole("button", { name: "打开账号菜单" }))
    const menu = await screen.findByRole("menu")
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent?.trim())
    ).toEqual(["个人资料", "偏好设置", "修改密码"])
    // 底栏已有主题/退出快捷按钮，菜单里不重复。
    expect(within(menu).queryByText("主题")).not.toBeInTheDocument()
    expect(within(menu).queryByText("退出登录")).not.toBeInTheDocument()

    await user.click(within(menu).getByRole("menuitem", { name: "个人资料" }))
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByRole("tab", { name: "个人资料" })).toHaveAttribute(
      "aria-selected",
      "true"
    )
  })
})
