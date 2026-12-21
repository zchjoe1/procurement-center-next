import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MailVoucherSection } from "./user-profile-dialog-mail-section"

const { toastSuccess, toastError } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}))
vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: toastError } }))

const providers = [
  {
    id: "qq",
    name: "QQ 邮箱",
    host: "imap.qq.com",
    port: 993,
    auth: "app-password",
    hint: "QQ 邮箱网页版 → 设置 → 账号 → 开启 IMAP/SMTP 服务 → 生成授权码（16 位）",
  },
  {
    id: "imap-custom",
    name: "其他（手填 IMAP）",
    host: "",
    port: 993,
    auth: "app-password",
    hint: "手填 IMAP 主机与端口",
  },
]

type Account = {
  id: number
  provider: string
  providerName: string
  host: string
  port: number
  tls: boolean
  username: string
  hint: string
  auth: string
  bindAt: string
  lastOkAt: string
  lastError: string
  lastUid: number
  messages: number
  matched: number
}

function makeAccount(over: Partial<Account> = {}): Account {
  return {
    id: 1,
    provider: "qq",
    providerName: "QQ 邮箱",
    host: "imap.qq.com",
    port: 993,
    tls: true,
    username: "2867419032@qq.com",
    hint: providers[0].hint,
    auth: "app-password",
    bindAt: "2026-12-20T01:00:00.000Z",
    lastOkAt: "",
    lastError: "",
    lastUid: 0,
    messages: 0,
    matched: 0,
    ...over,
  }
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

const fetchMock = vi.fn<
  (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
>()
let accounts: Account[] = []
let testResult: { ok: boolean; message: string } = {
  ok: true,
  message: "连接成功（已只读打开 INBOX）",
}
let postBodies: Record<string, unknown>[] = []
let testBodies: Record<string, unknown>[] = []

function setupFetch(initial: Account[] = []) {
  accounts = initial
  postBodies = []
  testBodies = []
  fetchMock.mockImplementation(async (input, init) => {
    const url = String(input)
    const method = init?.method ?? "GET"
    if (url === "/api/account/mail" && method === "GET") {
      return json({ ok: true, providers, accounts })
    }
    if (url === "/api/account/mail" && method === "POST") {
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>
      postBodies.push(body)
      accounts = [
        makeAccount({
          username: String(body.username ?? ""),
          provider: String(body.provider ?? "qq"),
          providerName: providers.find((p) => p.id === body.provider)?.name ?? "QQ 邮箱",
        }),
      ]
      return json({ ok: true, id: 1 })
    }
    if (url === "/api/account/mail/test" && method === "POST") {
      testBodies.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>)
      return json(testResult)
    }
    if (url.startsWith("/api/account/mail?id=") && method === "DELETE") {
      accounts = []
      return json({ ok: true, removed: 1 })
    }
    throw new Error(`unexpected fetch: ${method} ${url}`)
  })
}

beforeEach(() => {
  fetchMock.mockReset()
  toastSuccess.mockClear()
  toastError.mockClear()
  testResult = { ok: true, message: "连接成功（已只读打开 INBOX）" }
  vi.stubGlobal("fetch", fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("MailVoucherSection 未绑定", () => {
  it("展开表单 → 测试连接 → 保存并绑定后显示已连接", async () => {
    const user = userEvent.setup()
    setupFetch([])
    render(<MailVoucherSection />)

    expect(await screen.findByText("未绑定")).toBeVisible()
    await user.click(screen.getByRole("button", { name: "绑定邮箱" }))

    const box = screen.getByRole("group", { name: "绑定发票邮箱" })
    await user.type(within(box).getByLabelText("邮箱账号"), "2867419032@qq.com")
    await user.type(within(box).getByLabelText("授权码"), "abcdefghijklmnop")

    await user.click(within(box).getByRole("button", { name: "测试连接" }))
    expect(await screen.findByText(/连接成功/)).toBeVisible()
    expect(testBodies[0]).toMatchObject({
      provider: "qq",
      host: "imap.qq.com",
      port: 993,
      username: "2867419032@qq.com",
      secret: "abcdefghijklmnop",
    })

    await user.click(within(box).getByRole("button", { name: "保存并绑定" }))
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("邮箱已绑定"))
    expect(postBodies[0]).toMatchObject({
      provider: "qq",
      username: "2867419032@qq.com",
      secret: "abcdefghijklmnop",
    })
    expect(await screen.findByText("已绑定")).toBeVisible()
    expect(screen.getByText("QQ 邮箱 · 2867419032@qq.com")).toBeVisible()
  })

  it("表单校验缺字段时不发请求并给出提示", async () => {
    const user = userEvent.setup()
    setupFetch([])
    render(<MailVoucherSection />)
    await screen.findByText("未绑定")
    await user.click(screen.getByRole("button", { name: "绑定邮箱" }))
    await user.click(screen.getByRole("button", { name: "保存并绑定" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("请填写邮箱账号")
    expect(postBodies).toHaveLength(0)
  })
})

describe("MailVoucherSection 已绑定", () => {
  it("已连接显示账号与同步统计，提供测试/更换/解绑", async () => {
    const user = userEvent.setup()
    setupFetch([
      makeAccount({
        lastOkAt: new Date().toISOString(),
        messages: 214,
        matched: 132,
      }),
    ])
    render(<MailVoucherSection />)
    expect(await screen.findByText("已连接")).toBeVisible()
    expect(screen.getByText("已拉取邮件")).toBeVisible()
    expect(screen.getByText("214 封")).toBeVisible()
    expect(screen.getByText("匹配台账发票")).toBeVisible()
    expect(screen.getByText("132 张")).toBeVisible()
    expect(screen.getByRole("button", { name: "测试连接" })).toBeVisible()
    await user.click(screen.getByRole("button", { name: "邮箱操作" }))
    expect(await screen.findByRole("menuitem", { name: "更换邮箱" })).toBeVisible()
    expect(screen.getByRole("menuitem", { name: "解绑并清除数据" })).toBeVisible()
  })

  it("授权失效显示琥珀徽标、原因与重新绑定按钮", async () => {
    setupFetch([makeAccount({ lastError: "IMAP 登录失败：AUTHENTICATIONFAILED" })])
    render(<MailVoucherSection />)
    expect(await screen.findByText("需重新绑定")).toBeVisible()
    expect(screen.getByText(/授权或连接失效/)).toBeVisible()
    expect(screen.getByRole("button", { name: "重新绑定" })).toBeVisible()
  })

  it("解绑前二次确认，确认后调用 DELETE 并回到未绑定", async () => {
    const user = userEvent.setup()
    setupFetch([makeAccount({ lastOkAt: new Date().toISOString() })])
    render(<MailVoucherSection />)
    await screen.findByText("已连接")

    await user.click(screen.getByRole("button", { name: "邮箱操作" }))
    await user.click(await screen.findByRole("menuitem", { name: "解绑并清除数据" }))
    const dialog = await screen.findByRole("alertdialog")
    await user.click(within(dialog).getByRole("button", { name: "解绑" }))

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("已解绑并清除邮件数据"))
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input) === "/api/account/mail?id=1" && init?.method === "DELETE"
      )
    ).toBe(true)
    expect(await screen.findByText("未绑定")).toBeVisible()
  })
})
