import { afterEach, describe, expect, it, vi } from "vitest"

import { fetchPlanBridgeJson } from "./plan-bridge"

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

describe("fetchPlanBridgeJson", () => {
  it("配置 NC_BRIDGE_TOKEN 时带 Bearer 头", async () => {
    process.env.NC_BRIDGE_TOKEN = "plan-secret"
    getChannelValue.mockResolvedValue("http://bridge.local:18080")
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ rows: [["1"]] }), { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)

    await expect(fetchPlanBridgeJson("/inventory", 1000)).resolves.toEqual({ rows: [["1"]] })
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ Authorization: "Bearer plan-secret" })
  })
})
