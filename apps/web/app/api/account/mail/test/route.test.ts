import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { getSessionUser, tokenFromCookie } = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  tokenFromCookie: vi.fn(),
}))

vi.mock("@/lib/auth", () => ({ getSessionUser, tokenFromCookie }))

import { POST } from "./route"

const user = { id: 7, username: "u", name: "优", role: "viewer", status: "approved" }

function req(body: unknown, cookie = "pc_sid=ok") {
  return new NextRequest("http://localhost/api/account/mail/test", {
    method: "POST",
    headers: {
      ...(cookie ? { cookie } : {}),
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  getSessionUser.mockReset()
  tokenFromCookie.mockReset()
  tokenFromCookie.mockImplementation((header: string | null) =>
    header?.includes("ok") ? "ok" : undefined
  )
  getSessionUser.mockImplementation(async (token: string | undefined) =>
    token === "ok" ? user : null
  )
})

describe("POST /api/account/mail/test SSRF 防护", () => {
  it("拒绝回环与内网 host（返回 400）", async () => {
    for (const host of ["127.0.0.1", "localhost", "192.168.1.5", "169.254.169.254", "::1"]) {
      const res = await POST(
        req({
          provider: "imap-custom",
          host,
          port: 993,
          username: "a@example.com",
          secret: "code",
        })
      )
      expect(res.status, `host=${host}`).toBe(400)
      const json = (await res.json()) as { ok: boolean; error?: string; message?: string }
      expect(json.ok).toBe(false)
      expect(json.error).toContain("禁止连接内网或回环地址")
    }
  })

  it("拒绝非 IMAP 端口与非法端口（返回 400）", async () => {
    for (const port of [22, 80, 3000, 6379, 18080, 0, -1, 70000, true]) {
      const res = await POST(
        req({
          provider: "imap-custom",
          host: "imap.qq.com",
          port,
          username: "a@qq.com",
          secret: "code",
        })
      )
      expect(res.status, `port=${String(port)}`).toBe(400)
      const json = (await res.json()) as { ok: boolean; error?: string }
      expect(json.ok).toBe(false)
      expect(json.error).toMatch(/IMAP 端口/)
    }
  })
})
