import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getChannelValue: vi.fn(),
}))

vi.mock("@/lib/channel-config", () => ({
  getChannelValue: mocks.getChannelValue,
}))

import { callTextLLM } from "./llm"

const originalFetch = globalThis.fetch

beforeEach(() => {
  mocks.getChannelValue.mockReset()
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
})
