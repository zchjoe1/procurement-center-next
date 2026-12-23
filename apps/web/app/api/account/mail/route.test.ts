import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const {
  getSessionUser,
  tokenFromCookie,
  getMailOverview,
  saveAccount,
  removeAccount,
  syncAccountById,
} = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  tokenFromCookie: vi.fn(),
  getMailOverview: vi.fn(),
  saveAccount: vi.fn(),
  removeAccount: vi.fn(),
  syncAccountById: vi.fn(),
}))

vi.mock("@/lib/auth", () => ({ getSessionUser, tokenFromCookie }))
vi.mock("@/lib/mail-service", () => ({
  getMailOverview,
  saveAccount,
  removeAccount,
  syncAccountById,
}))

import { DELETE, GET, POST } from "./route"
import { ImapHostGuardError } from "@/lib/mail-host-guard"

const user = { id: 7, username: "u", name: "优", role: "viewer", status: "approved" }

function req(method: string, url: string, body?: string, cookie = "pc_sid=ok") {
  return new NextRequest(`http://localhost${url}`, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    ...(body ? { body } : {}),
  })
}

beforeEach(() => {
  getSessionUser.mockReset()
  tokenFromCookie.mockReset()
  getMailOverview.mockReset()
  saveAccount.mockReset()
  removeAccount.mockReset()
  syncAccountById.mockReset()
  tokenFromCookie.mockImplementation((header: string | null) =>
    header?.includes("ok") ? "ok" : undefined
  )
  getSessionUser.mockImplementation(async (token: string | undefined) =>
    token === "ok" ? user : null
  )
  syncAccountById.mockResolvedValue(null)
})

describe("GET /api/account/mail", () => {
  it("未登录 401", async () => {
    const res = await GET(req("GET", "/api/account/mail", undefined, ""))
    expect(res.status).toBe(401)
    expect(getMailOverview).not.toHaveBeenCalled()
  })

  it("返回自己的绑定总览", async () => {
    getMailOverview.mockResolvedValue({ providers: [{ id: "qq" }], accounts: [] })
    const res = await GET(req("GET", "/api/account/mail"))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, providers: [{ id: "qq" }], accounts: [] })
    expect(getMailOverview).toHaveBeenCalledWith(7)
  })
})

describe("POST /api/account/mail", () => {
  it("绑定成功返回 id 并后台触发首次同步", async () => {
    saveAccount.mockResolvedValue(5)
    const res = await POST(
      req(
        "POST",
        "/api/account/mail",
        JSON.stringify({
          provider: "qq",
          username: "a@qq.com",
          secret: "auth-code",
        })
      )
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, id: 5 })
    expect(saveAccount).toHaveBeenCalledWith({
      userId: 7,
      provider: "qq",
      host: undefined,
      port: undefined,
      username: "a@qq.com",
      secret: "auth-code",
    })
    expect(syncAccountById).toHaveBeenCalledWith(5)
  })

  it("校验类错误回 400 带可读原因", async () => {
    saveAccount.mockRejectedValue(new Error("缺少授权码 / 客户端专用密码"))
    const res = await POST(req("POST", "/api/account/mail", JSON.stringify({})))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe("缺少授权码 / 客户端专用密码")
  })

  it("非法 JSON 回 400", async () => {
    const res = await POST(req("POST", "/api/account/mail", "{bad"))
    expect(res.status).toBe(400)
    expect(saveAccount).not.toHaveBeenCalled()
  })

  it("SSRF 拦截错误与非法端口类型回 400", async () => {
    saveAccount.mockRejectedValue(new ImapHostGuardError("禁止连接内网或回环地址"))
    const blocked = await POST(
      req(
        "POST",
        "/api/account/mail",
        JSON.stringify({
          provider: "imap-custom",
          host: "127.0.0.1",
          port: 993,
          username: "a@qq.com",
          secret: "auth-code",
        })
      )
    )
    expect(blocked.status).toBe(400)
    expect((await blocked.json()).error).toBe("禁止连接内网或回环地址")

    saveAccount.mockReset()
    const badPortType = await POST(
      req(
        "POST",
        "/api/account/mail",
        JSON.stringify({
          provider: "imap-custom",
          host: "imap.qq.com",
          port: { bad: true },
          username: "a@qq.com",
          secret: "auth-code",
        })
      )
    )
    expect(badPortType.status).toBe(400)
    expect(saveAccount).not.toHaveBeenCalled()
  })
})

describe("DELETE /api/account/mail", () => {
  it("缺 id 回 400；禁止解绑他人回 403；成功回 removed", async () => {
    expect((await DELETE(req("DELETE", "/api/account/mail"))).status).toBe(400)

    removeAccount.mockResolvedValue({ ok: false, status: 403, message: "只能解绑自己的邮箱" })
    const denied = await DELETE(req("DELETE", "/api/account/mail?id=3"))
    expect(denied.status).toBe(403)
    expect(removeAccount).toHaveBeenCalledWith(7, 3, { isAdmin: false })

    removeAccount.mockResolvedValue({ ok: true, removed: 1 })
    const ok = await DELETE(req("DELETE", "/api/account/mail?id=3"))
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual({ ok: true, removed: 1 })
  })
})
