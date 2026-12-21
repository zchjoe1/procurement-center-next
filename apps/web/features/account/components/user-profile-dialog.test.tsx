import { readFileSync } from "node:fs"

import { useState } from "react"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { LANDING_STORAGE_KEY, type ProfileDialogTab } from "./data"
import { UserProfileDialog } from "./user-profile-dialog"

// 主题与提示的接线都 mock 掉：保存断言看调用与落值。
// vi.mock 工厂被提升到文件顶部，顶层变量须经 vi.hoisted 注入。
const { setTheme, toastSuccess } = vi.hoisted(() => ({
  setTheme: vi.fn(),
  toastSuccess: vi.fn(),
}))
vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "system", setTheme }),
}))
vi.mock("sonner", () => ({ toast: { success: toastSuccess } }))

vi.mock("./user-profile-dialog-profile-tab", async (_importOriginal) => {
  // 个人资料 tab 的 fetch 断言在其自己的用例里做；这里默认替换成桩，
  // 让表单类用例不依赖网络。
  return { ProfileTabContent: () => <div data-testid="profile-tab-stub" /> }
})

/** The dialog as the account menu drives it: open, on a tab, both its own. */
function Harness({ tab }: { tab: ProfileDialogTab }) {
  const [open, setOpen] = useState(true)
  const [activeTab, setActiveTab] = useState(tab)
  return (
    <UserProfileDialog
      open={open}
      onOpenChange={setOpen}
      activeTab={activeTab}
      onActiveTabChange={setActiveTab}
    />
  )
}

async function openOn(tab: ProfileDialogTab = "profile") {
  const user = userEvent.setup()
  render(<Harness tab={tab} />)
  const dialog = await screen.findByRole("dialog")
  return {
    user,
    dialog,
    save: () =>
      user.click(within(dialog).getByRole("button", { name: "保存" })),
    openTab: (name: string) =>
      user.click(within(dialog).getByRole("tab", { name })),
  }
}

async function expectClosed() {
  // Testing Library's waitFor, not Vitest's: like userEvent, it lets the
  // close transition finish without React's act() warnings.
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  )
}

beforeAll(() => {
  URL.createObjectURL = vi.fn(() => "blob:picked-image")
  URL.revokeObjectURL = vi.fn()
})

const fetchMock = vi.fn<
  (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
>()

beforeAll(() => {
  // 偏好设置里新增了「邮箱（发票凭证）」，挂载时读绑定现状；默认返回未绑定。
  fetchMock.mockImplementation(async (input) => {
    const url = String(input)
    if (url === "/api/account/mail") {
      return new Response(JSON.stringify({ ok: true, providers: [], accounts: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    }
    throw new Error(`unexpected fetch: ${url}`)
  })
  vi.stubGlobal("fetch", fetchMock)
})

afterAll(() => {
  vi.unstubAllGlobals()
})

beforeEach(() => {
  setTheme.mockClear()
  toastSuccess.mockClear()
  window.localStorage.clear()
  fetchMock.mockClear()
})

// 2026-11-17, the sheets and dialogs pass ("standard font family и
// standard font size"): the block set the title at 18px, the descriptions,
// pickers and tooltips at 14px over the fields' 12, and its badges at 10px.
describe("UserProfileDialog type", () => {
  it("sets every tab at the primitives' sizes", async () => {
    const { dialog, openTab } = await openOn("profile")
    const title = dialog.querySelector<HTMLElement>("[data-slot=dialog-title]")!
    expect(title.className).not.toMatch(/text-(lg|base)/)

    for (const tab of ["个人资料", "偏好设置"]) {
      await openTab(tab)
      // What the block set over the primitives' own sizes.
      const set = dialog.querySelectorAll<HTMLElement>(
        "[data-slot=field-description], [data-slot=select-trigger], [data-slot=badge]"
      )
      for (const node of set) {
        expect(node.className, tab).not.toMatch(
          /(^|\s)text-(sm|base|lg)(\s|$)|text-\[0\.625rem\]|font-mono/
        )
      }
    }
  })

  it("brings no off-scale size back in its source", () => {
    expect(
      readFileSync(
        "features/account/components/user-profile-dialog.tsx",
        "utf8"
      )
    ).not.toMatch(
      /(?<!-)\bfont-mono\b|text-\[\d+px\]|\btext-(sm|base|lg|xl)\b|<Badge[^>]*size="(sm|xs)"/
    )
  })
})

describe("UserProfileDialog 偏好保存", () => {
  it("saves the theme and the landing view, then closes", async () => {
    const { save, openTab } = await openOn("profile")

    await openTab("偏好设置")
    // 主题保持初始「跟随系统」，直接保存也应写回同值并关闭。
    await save()

    expect(setTheme).toHaveBeenCalledWith("system")
    expect(window.localStorage.getItem(LANDING_STORAGE_KEY)).toBe("/")
    expect(toastSuccess).toHaveBeenCalledWith("偏好已保存")
    await expectClosed()
  })

  it("keeps the pickers on the form's values across tab switches", async () => {
    const { user, dialog, openTab } = await openOn("profile")

    await openTab("偏好设置")
    const landing = within(dialog).getByLabelText("登录后打开")
    expect(landing).toHaveTextContent("首页")

    await user.click(landing)
    // Select 的弹层走 portal、异步挂载；CI 并行时挂载更慢，必须等
    // 选项出现再点，否则同步 getByRole 会赶在挂载前报「找不到 option」。
    await user.click(await screen.findByRole("option", { name: /标准知识库/ }))
    await openTab("个人资料")
    await openTab("偏好设置")
    expect(within(dialog).getByLabelText("登录后打开")).toHaveTextContent(
      "标准知识库"
    )
  })

  it("saves the picked landing view to localStorage", async () => {
    const { user, dialog, save } = await openOn("preferences")

    await user.click(within(dialog).getByLabelText("登录后打开"))
    await user.click(await screen.findByRole("option", { name: /采购分析/ }))
    await save()

    expect(window.localStorage.getItem(LANDING_STORAGE_KEY)).toBe("/analysis/procurement")
    await expectClosed()
  })

  it("seeds the landing picker from localStorage", async () => {
    window.localStorage.setItem(LANDING_STORAGE_KEY, "/ledger/standards")
    const { dialog, openTab } = await openOn("profile")

    await openTab("偏好设置")
    expect(within(dialog).getByLabelText("登录后打开")).toHaveTextContent(
      "标准知识库"
    )
  })

  it("lets the form, not the browser, check the fields", async () => {
    const { dialog } = await openOn()

    const form = dialog.querySelector("form")
    expect(form).toHaveAttribute("novalidate")
    expect(within(dialog).getByRole("button", { name: "保存" })).toBe(
      form?.querySelector("button[type=submit]")
    )
  })
})
