import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { fetchPlanBridgeJson } from "./plan-bridge"

const { getChannelValue, lookup } = vi.hoisted(() => ({
  getChannelValue: vi.fn<(key: string) => Promise<string>>(),
  lookup: vi.fn(),
}))

vi.mock("node:dns/promises", () => ({
  lookup,
}))
vi.mock("@/lib/channel-config", () => ({
  getChannelValue: (key: string) => getChannelValue(key),
}))

const origToken = process.env.NC_BRIDGE_TOKEN

beforeEach(() => {
  lookup.mockReset().mockResolvedValue([{ address: "10.0.0.9", family: 4 }])
})

afterEach(() => {
  vi.unstubAllGlobals()
  getChannelValue.mockReset()
  if (origToken === undefined) delete process.env.NC_BRIDGE_TOKEN
  else process.env.NC_BRIDGE_TOKEN = origToken
})

describe("fetchPlanBridgeJson", () => {
  it("配置 NC_BRIDGE_TOKEN 时带 Bearer 头且禁止重定向", async () => {
    process.env.NC_BRIDGE_TOKEN = "plan-secret"
    getChannelValue.mockResolvedValue("http://bridge.local:18080")
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ rows: [["1"]] }), { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)

    await expect(fetchPlanBridgeJson("/inventory", 1000)).resolves.toEqual({ rows: [["1"]] })
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ Authorization: "Bearer plan-secret" })
    expect(fetchMock.mock.calls[0][1].redirect).toBe("error")
  })

  it("桥地址解析到云元数据 IP 时拦截且不发请求", async () => {
    getChannelValue.mockResolvedValue("http://evil.nip.io:18080")
    lookup.mockResolvedValueOnce([{ address: "169.254.169.254", family: 4 }])
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    await expect(fetchPlanBridgeJson("/inventory", 1000)).rejects.toThrow("禁止指向")
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
