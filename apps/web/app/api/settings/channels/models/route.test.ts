// @vitest-environment node
import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const authMock = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  tokenFromCookie: vi.fn((cookie: string | null | undefined) => cookie ?? ""),
}))
const llmMock = vi.hoisted(() => ({
  llmConfig: vi.fn(),
}))
const dnsMock = vi.hoisted(() => ({
  lookup: vi.fn(),
}))

vi.mock("node:dns/promises", () => ({
  lookup: dnsMock.lookup,
}))
vi.mock("@/lib/auth", () => ({
  getSessionUser: authMock.getSessionUser,
  tokenFromCookie: authMock.tokenFromCookie,
}))
vi.mock("@/lib/llm", () => ({
  llmConfig: llmMock.llmConfig,
}))

import { GET } from "./route"

function request(cookie?: string) {
  return new NextRequest("http://localhost/api/settings/channels/models", {
    headers: cookie ? { cookie } : {},
  })
}

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  authMock.getSessionUser.mockReset()
  authMock.tokenFromCookie.mockReset().mockImplementation((cookie) => cookie ?? "")
  llmMock.llmConfig.mockReset()
  dnsMock.lookup.mockReset().mockResolvedValue([{ address: "10.0.0.9", family: 4 }])
  fetchMock = vi.fn()
  vi.stubGlobal("fetch", fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("GET /api/settings/channels/models", () => {
  it("未登录返回 401，viewer 返回 403，都不调用网关", async () => {
    authMock.getSessionUser.mockResolvedValueOnce(null)
    let res = await GET(request())
    expect(res.status).toBe(401)
    expect(await res.json()).toMatchObject({ ok: false })

    authMock.getSessionUser.mockResolvedValueOnce({ role: "viewer" })
    res = await GET(request("session=viewer"))
    expect(res.status).toBe(403)
    expect((await res.json()).ok).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("未配置网关 Key 或地址时返回可读错误 400，不调用网关", async () => {
    authMock.getSessionUser.mockResolvedValue({ role: "admin" })

    llmMock.llmConfig.mockResolvedValueOnce({
      baseUrl: "http://gw.example/v1",
      apiKey: "",
    })
    let res = await GET(request("session=admin"))
    expect(res.status).toBe(400)
    let body = await res.json()
    expect(body.ok).toBe(false)
    expect(body.error).toContain("未配置大模型网关 Key")

    llmMock.llmConfig.mockResolvedValueOnce({ baseUrl: "", apiKey: "sk-test" })
    res = await GET(request("session=admin"))
    expect(res.status).toBe(400)
    body = await res.json()
    expect(body.error).toContain("未配置大模型网关地址")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("管理员调用网关 /models 返回去重后的模型 id，且响应不泄露 Key", async () => {
    authMock.getSessionUser.mockResolvedValue({ role: "admin" })
    llmMock.llmConfig.mockResolvedValue({
      baseUrl: "http://gw.example/v1",
      apiKey: "sk-secret-key",
    })
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          object: "list",
          data: [
            { id: "gpt-4o" },
            { id: "mimo-v2.6-pro" },
            { id: "gpt-4o" },
            { id: "  " },
            {},
            "deepseek-v4.1-flash",
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    )

    const res = await GET(request("session=admin"))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toEqual({
      ok: true,
      models: ["gpt-4o", "mimo-v2.6-pro", "deepseek-v4.1-flash"],
    })
    expect(JSON.stringify(body)).not.toContain("sk-secret-key")

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe("http://gw.example/v1/models")
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer sk-secret-key"
    )
    expect(init.cache).toBe("no-store")
    expect(init.redirect).toBe("error")
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it("网关 HTTP 错误、非法 JSON、格式不对都返回可读错误 502", async () => {
    authMock.getSessionUser.mockResolvedValue({ role: "admin" })
    llmMock.llmConfig.mockResolvedValue({
      baseUrl: "http://gw.example/v1",
      apiKey: "sk-secret-key",
    })

    fetchMock.mockResolvedValueOnce(new Response("nope", { status: 401 }))
    let res = await GET(request("session=admin"))
    expect(res.status).toBe(502)
    let body = await res.json()
    expect(body.error).toContain("HTTP 401")
    expect(JSON.stringify(body)).not.toContain("sk-secret-key")

    fetchMock.mockResolvedValueOnce(new Response("not-json", { status: 200 }))
    res = await GET(request("session=admin"))
    expect(res.status).toBe(502)
    body = await res.json()
    expect(body.error).toContain("不是合法 JSON")

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ models: [] }), { status: 200 })
    )
    res = await GET(request("session=admin"))
    expect(res.status).toBe(502)
    body = await res.json()
    expect(body.error).toContain("格式不正确")
  })

  it("超时返回 504 可读错误，连接失败返回 502", async () => {
    authMock.getSessionUser.mockResolvedValue({ role: "admin" })
    llmMock.llmConfig.mockResolvedValue({
      baseUrl: "http://gw.example/v1",
      apiKey: "sk-secret-key",
    })

    fetchMock.mockRejectedValueOnce(
      Object.assign(new Error("aborted"), { name: "AbortError" })
    )
    let res = await GET(request("session=admin"))
    expect(res.status).toBe(504)
    let body = await res.json()
    expect(body.error).toContain("读取模型列表超时")

    fetchMock.mockRejectedValueOnce(new Error("getaddrinfo ENOTFOUND"))
    res = await GET(request("session=admin"))
    expect(res.status).toBe(502)
    body = await res.json()
    expect(body.error).toContain("无法连接大模型网关")
    expect(JSON.stringify(body)).not.toContain("sk-secret-key")
  })

  it("域名 DNS 解析到云元数据地址时返回 400 且不发起 fetch", async () => {
    authMock.getSessionUser.mockResolvedValue({ role: "admin" })
    llmMock.llmConfig.mockResolvedValue({
      baseUrl: "http://evil.nip.io/v1",
      apiKey: "sk-secret-key",
    })
    dnsMock.lookup.mockResolvedValueOnce([{ address: "169.254.169.254", family: 4 }])

    const res = await GET(request("session=admin"))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toContain("禁止指向")
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
