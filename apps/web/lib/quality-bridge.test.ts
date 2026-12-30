import { afterEach, describe, expect, it, vi } from "vitest"

import { qualityBridgeGet } from "./quality-bridge"

const { getChannelValue } = vi.hoisted(() => ({
  getChannelValue: vi.fn<(key: string) => Promise<string>>(),
}))

vi.mock("@/lib/channel-config", () => ({
  getChannelValue: (key: string) => getChannelValue(key),
}))

const origToken = process.env.NC_BRIDGE_TOKEN

afterEach(() => {
  vi.unstubAllGlobals()
  getChannelValue.mockReset()
  if (origToken === undefined) delete process.env.NC_BRIDGE_TOKEN
  else process.env.NC_BRIDGE_TOKEN = origToken
})

describe("qualityBridgeGet", () => {
  it("配置 NC_BRIDGE_TOKEN 时带 Bearer 头并保留 Accept", async () => {
    process.env.NC_BRIDGE_TOKEN = "lims-secret"
    getChannelValue.mockResolvedValue("http://bridge.local:18080")
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ rows: [] }), { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)

    await expect(qualityBridgeGet("/lims/intest")).resolves.toEqual({ rows: [] })
    expect(fetchMock.mock.calls[0][1].headers).toEqual({
      Accept: "application/json",
      Authorization: "Bearer lims-secret",
    })
  })

  it("未配置 token 时只发 Accept", async () => {
    delete process.env.NC_BRIDGE_TOKEN
    getChannelValue.mockResolvedValue("http://bridge.local:18080")
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ rows: [] }), { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)

    await qualityBridgeGet("/lims/intest")
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ Accept: "application/json" })
  })
})
