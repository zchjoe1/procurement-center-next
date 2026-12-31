// @vitest-environment node
import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  tokenFromCookie: vi.fn((cookie: string | null | undefined) => cookie ?? ""),
  getChannelValue: vi.fn(),
  setLastTest: vi.fn(),
  lookup: vi.fn(),
}))

vi.mock("node:dns/promises", () => ({
  lookup: mocks.lookup,
}))
vi.mock("@/lib/auth", () => ({
  getSessionUser: mocks.getSessionUser,
  tokenFromCookie: mocks.tokenFromCookie,
}))
vi.mock("@/lib/channel-config", () => ({
  getChannelValue: mocks.getChannelValue,
  setLastTest: mocks.setLastTest,
}))

import { POST } from "./route"

const origToken = process.env.NC_BRIDGE_TOKEN

function post(id: string) {
  return POST(
    new NextRequest("http://localhost/api/settings/channels/test", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: "pc_sid=admin-token",
      },
      body: JSON.stringify({ id }),
    })
  )
}

beforeEach(() => {
  mocks.getSessionUser.mockReset().mockResolvedValue({ role: "admin" })
  mocks.getChannelValue.mockReset()
  mocks.setLastTest.mockReset().mockResolvedValue(undefined)
  mocks.lookup.mockReset().mockResolvedValue([{ address: "10.0.0.9", family: 4 }])
  vi.stubGlobal("fetch", vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
  if (origToken === undefined) delete process.env.NC_BRIDGE_TOKEN
  else process.env.NC_BRIDGE_TOKEN = origToken
})

describe("POST /api/settings/channels/test SSRF DNS 校验与禁止重定向（F-05）", () => {
  it("bridge 探活禁止重定向、保留 Bearer token，并拦截解析到云元数据 IP 的域名", async () => {
    process.env.NC_BRIDGE_TOKEN = "bridge-tok"
    mocks.getChannelValue.mockResolvedValueOnce("http://bridge.local:18080")
    const fetchMock = vi.fn().mockResolvedValue(new Response("ok", { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)

    const okRes = await post("bridge")
    expect(okRes.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      redirect: "error",
      cache: "no-store",
      headers: { Authorization: "Bearer bridge-tok" },
    })

    // DNS 解析到元数据 IP 时不发起 fetch
    mocks.getChannelValue.mockResolvedValueOnce("http://evil.nip.io:18080")
    mocks.lookup.mockResolvedValueOnce([{ address: "169.254.169.254", family: 4 }])
    const blockedRes = await post("bridge")
    const blockedBody = (await blockedRes.json()) as { test: { ok: boolean; message: string } }
    expect(blockedBody.test.ok).toBe(false)
    expect(blockedBody.test.message).toContain("禁止指向")
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("llm 探活禁止重定向，并拦截解析到云元数据 IP 的域名", async () => {
    mocks.getChannelValue.mockImplementation(async (key: string) => {
      if (key === "llm.baseUrl") return "https://gw.example/v1"
      if (key === "llm.apiKey") return "sk-test"
      if (key === "llm.visionModel") return "mimo-v2.6-pro"
      return ""
    })
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [{ id: "mimo-v2.6-pro" }] }), { status: 200 })
    )
    vi.stubGlobal("fetch", fetchMock)

    const okRes = await post("llm")
    expect(okRes.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      redirect: "error",
      cache: "no-store",
    })

    mocks.lookup.mockResolvedValueOnce([{ address: "100.100.100.200", family: 4 }])
    const blockedRes = await post("llm")
    const blockedBody = (await blockedRes.json()) as { test: { ok: boolean; message: string } }
    expect(blockedBody.test.ok).toBe(false)
    expect(blockedBody.test.message).toContain("禁止指向")
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
