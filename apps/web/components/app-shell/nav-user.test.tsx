import { readFileSync } from "node:fs"

import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { SidebarProvider } from "@/components/ui/sidebar"
import {
  PROFILE_DIALOG_TABS,
} from "@/features/account/components/data"

import { USER } from "./data"
import { NavUser, type ShellUser } from "./nav-user"

/** The names of a labelled group's items, as the menu reads them. */
function itemsIn(menu: HTMLElement, group: string) {
  return within(within(menu).getByRole("group", { name: group }))
    .getAllByRole("menuitem")
    .map((item) => item.textContent?.trim())
}

// userEvent wraps each step in act, so the menu's and the dialog's own
// transitions settle inside the test's awaits rather than after them.
const ADMIN_USER: ShellUser = { name: "管理员", username: "admin", role: "admin" }

async function openMenu(user: ShellUser = ADMIN_USER) {
  const userEvent_ = userEvent.setup()
  render(
    <SidebarProvider>
      <NavUser user={user} />
    </SidebarProvider>
  )
  await userEvent_.click(screen.getByRole("button", { name: "Open user menu" }))
  return { user: userEvent_, menu: await screen.findByRole("menu") }
}

describe("NavUser account items", () => {
  it("账户组收敛为两个页签，无模板的工作区/团队/账单", async () => {
    const { menu } = await openMenu()

    const account = itemsIn(menu, "账户")
    expect(account).toEqual(["个人资料", "偏好设置"])
    // Every tab once, none dropped and none twice.
    expect(account).toHaveLength(PROFILE_DIALOG_TABS.length)
    expect(within(menu).queryByText("Settings")).not.toBeInTheDocument()
    expect(within(menu).queryByRole("group", { name: "工作区" })).not.toBeInTheDocument()
  })

  it("在账号名下显示工作区，不显示邮箱", async () => {
    const { menu } = await openMenu()

    expect(within(menu).getByText("物资采购中心")).toBeInTheDocument()
    expect(within(menu).queryByText(USER.subtitle)).not.toBeInTheDocument()
  })

  it("sets its type at the sidebar's sizes", async () => {
    const { menu } = await openMenu()

    // jsdom computes no Tailwind, so read the classes and the rule.
    // globals.css makes text-xs 13px in the menu, as in the sidebar.
    expect(menu.closest("[data-account-menu]")).toHaveAttribute(
      "data-slot",
      "dropdown-menu-content"
    )
    const rule = readFileSync("app/globals.css", "utf8").match(
      /\[data-account-menu\][^{]*\{([^}]*)\}/
    )?.[1]
    expect(rule).toContain("--text-xs: 0.8125rem;")
    expect(rule).toContain("--leading-relaxed: 1.5;")

    // The name as on the sidebar's account row, 14px semibold.
    expect(within(menu).getByText("管理员")).toHaveClass(
      "text-sm",
      "font-semibold"
    )
    expect(
      menu.querySelectorAll(
        '[class*="text-sm"][class*="font-semibold"], [class*="text-base"], [class*="text-["]'
      )
    ).toHaveLength(1)
  })

  it("opens the dialog on the tab the item names, and closes on Cancel", async () => {
    const { user, menu } = await openMenu()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()

    await user.click(within(menu).getByRole("menuitem", { name: "偏好设置" }))

    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByRole("heading", { name: "偏好设置" })).toBeVisible()
    expect(within(dialog).getByRole("tab", { name: "偏好设置" })).toHaveAttribute(
      "aria-selected",
      "true"
    )

    // The rail still switches tabs once the dialog is open.
    await user.click(within(dialog).getByRole("tab", { name: "个人资料" }))
    expect(
      await within(dialog).findByRole("heading", { name: "个人资料" })
    ).toBeVisible()

    await user.click(within(dialog).getByRole("button", { name: "取消" }))
    // Testing Library's waitFor, not Vitest's: it polls inside act, so the
    // dialog's closing updates land in it. Vitest's left them outside act
    // when the full suite ran under load (2026-11-17).
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )
  })

  it("个人资料 tab 展示 /api/auth/profile 带出的当前账号（只读）", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          user: { id: 1, username: "admin", name: "管理员", role: "admin", status: "active" },
        }),
        { status: 200 }
      )
    )
    const { user, menu } = await openMenu()
    await user.click(within(menu).getByRole("menuitem", { name: "个人资料" }))

    const dialog = await screen.findByRole("dialog")
    expect(await within(dialog).findByLabelText("姓名")).toHaveValue("管理员")
    expect(within(dialog).getByLabelText("用户名")).toHaveValue("admin")
    expect(within(dialog).getByLabelText("角色")).toHaveValue("管理员")
    expect(fetchSpy).toHaveBeenCalledWith("/api/auth/profile")
  })
})

describe("侧栏账号", () => {
  it("显示真实登录者姓名与缩写，不带模板账号", () => {
    render(
      <SidebarProvider>
        <NavUser user={{ name: "曾超", username: "zchjoe", role: "admin" }} />
      </SidebarProvider>
    )

    expect(screen.getAllByText("曾").length).toBeGreaterThan(0)
    expect(screen.getAllByText("曾超").length).toBeGreaterThan(0)
    expect(screen.getAllByText("采购中心管理员").length).toBeGreaterThan(0)
    expect(screen.queryByText("管理员")).not.toBeInTheDocument()
    expect(screen.queryByDisplayValue(USER.subtitle)).not.toBeInTheDocument()
  })

  it("普通用户显示自己的姓名与普通用户副标题", () => {
    render(
      <SidebarProvider>
        <NavUser user={{ name: "明军", username: "000268", role: "viewer" }} />
      </SidebarProvider>
    )

    expect(screen.getAllByText("明").length).toBeGreaterThan(0)
    expect(screen.getAllByText("明军").length).toBeGreaterThan(0)
    expect(screen.getAllByText("采购中心用户").length).toBeGreaterThan(0)
    expect(screen.queryByText("采购中心管理员")).not.toBeInTheDocument()
  })
})
