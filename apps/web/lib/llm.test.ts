import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getChannelValue: vi.fn(),
  lookup: vi.fn(),
}))

vi.mock("node:dns/promises", () => ({
  lookup: mocks.lookup,
}))
vi.mock("@/lib/channel-config", () => ({
  getChannelValue: mocks.getChannelValue,
}))

import { callTextLLM } from "./llm"

const originalFetch = globalThis.fetch

beforeEach(() => {
  mocks.getChannelValue.mockReset()
  mocks.lookup.mockReset().mockResolvedValue([{ address: "10.0.0.9", family: 4 }])
})

afterEach(() => {
  globalThis.fetch = originalFetch
  vi.restoreAllMocks()
})

describe("llm SSRF 防护与单次配置读取", () => {
  it("拒绝指向云元数据地址的 baseUrl 且不发起 fetch", async () => {
    const fetchSpy = vi.fn()
    globalThis.fetch = fetchSpy as unknown as typeof fetch

    mocks.getChannelValue.mockImplementation(async (key: string) => {
      if (key === "llm.baseUrl") return "http://169.254.169.254/latest/meta-data"
      if (key === "llm.apiKey") return "sk-test"
      if (key === "llm.visionModel") return "mimo-v2.6-pro"
      return ""
    })

    const res = await callTextLLM("prompt", "content")
    expect(res.ok).toBe(false)
    expect(res.message).toMatch(/禁止指向/)
    expect(fetchSpy).not.toHaveBeenCalled()
    // 仅读一遍 llmConfig（3 个键），不重复查库
    expect(mocks.getChannelValue).toHaveBeenCalledTimes(3)
  })

  it("域名 DNS 解析到云元数据 IP 时拒绝且不发起 fetch；合法调用必须显式 redirect: error", async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), {
        status: 200,
      })
    )
    globalThis.fetch = fetchSpy as unknown as typeof fetch

    mocks.getChannelValue.mockImplementation(async (key: string) => {
      if (key === "llm.baseUrl") return "https://gw.example/v1"
      if (key === "llm.apiKey") return "sk-test"
      if (key === "llm.visionModel") return "mimo-v2.6-pro"
      return ""
    })

    mocks.lookup.mockResolvedValueOnce([{ address: "169.254.169.254", family: 4 }])
    const blocked = await callTextLLM("prompt", "content")
    expect(blocked.ok).toBe(false)
    expect(blocked.message).toMatch(/禁止指向/)
    expect(fetchSpy).not.toHaveBeenCalled()

    const ok = await callTextLLM("prompt", "content")
    expect(ok.ok).toBe(true)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(fetchSpy.mock.calls[0][1]).toMatchObject({ redirect: "error" })
  })
})
