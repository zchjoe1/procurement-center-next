import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const store = new Map<string, string>()

vi.mock("@/lib/auth", () => ({
  tokenFromCookie: (cookie: string | null) =>
    cookie?.includes("admin-token") ? "admin-token" : undefined,
  getSessionUser: async (token: string | undefined) =>
    token === "admin-token"
      ? {
          id: 1,
          username: "admin",
          name: "管理员",
          role: "admin",
          status: "approved",
          ncPerson: "",
          email: "",
        }
      : null,
}))

vi.mock("@/lib/channel-config", async () => {
  const CHANNEL_KEYS = [
    "bridge.baseUrl",
    "llm.baseUrl",
    "llm.apiKey",
    "llm.visionModel",
  ] as const
  const FALLBACKS: Record<string, { env: string; fallback: string }> = {
    "bridge.baseUrl": { env: "NC_BRIDGE_URL", fallback: "" },
    "llm.baseUrl": { env: "LLM_BASE_URL", fallback: "http://127.0.0.1:3002/v1" },
    "llm.apiKey": { env: "LLM_API_KEY", fallback: "" },
    "llm.visionModel": { env: "LLM_VISION_MODEL", fallback: "mimo-v2.6-pro" },
  }
  return {
    CHANNEL_KEYS,
    SECRET_KEYS: ["llm.apiKey"],
    isMaskedValue: (v: string) => v.includes("•"),
    maskSecret: (v: string) => (v ? `${"•".repeat(12)}${v.slice(-4)}` : ""),
    getLastTest: async (channelId: string) => {
      const raw = store.get(`${channelId}.lastTest`)
      if (!raw) return null
      try {
        return JSON.parse(raw)
      } catch {
        return null
      }
    },
    getChannel: async (key: string) => {
      const dbVal = store.get(key)
      if (dbVal && dbVal.trim()) return { value: dbVal.trim(), source: "db" as const }
      const envVal = process.env[FALLBACKS[key].env]
      if (envVal && envVal.trim()) return { value: envVal.trim(), source: "env" as const }
      return { value: FALLBACKS[key].fallback, source: "default" as const }
    },
    setChannelValue: async (key: string, value: string) => {
      const trimmed = value.trim()
      if (!trimmed) store.delete(key)
      else store.set(key, trimmed)
    },
    clearChannelKeys: async (keys: readonly string[]) => {
      for (const k of keys) store.delete(k)
    },
  }
})

import { DELETE, GET, PUT } from "./route"

const originalLlmBase = process.env.LLM_BASE_URL
const originalLlmKey = process.env.LLM_API_KEY

function put(updates: { key: string; value: string }[]) {
  return PUT(
    new NextRequest("http://localhost/api/settings/channels", {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        cookie: "pc_sid=admin-token",
      },
      body: JSON.stringify({ updates }),
    })
  )
}

function del(keys: string[]) {
  return DELETE(
    new NextRequest("http://localhost/api/settings/channels", {
      method: "DELETE",
      headers: {
        "content-type": "application/json",
        cookie: "pc_sid=admin-token",
      },
      body: JSON.stringify({ keys }),
    })
  )
}

beforeEach(() => {
  store.clear()
  delete process.env.LLM_BASE_URL
  delete process.env.LLM_API_KEY
})

afterEach(() => {
  if (originalLlmBase === undefined) delete process.env.LLM_BASE_URL
  else process.env.LLM_BASE_URL = originalLlmBase
  if (originalLlmKey === undefined) delete process.env.LLM_API_KEY
  else process.env.LLM_API_KEY = originalLlmKey
})

describe("PUT /api/settings/channels URL 校验与防 Key 外发", () => {
  it("拒绝非法协议、云元数据地址且不做部分写入", async () => {
    const badProto = await put([
      { key: "llm.visionModel", value: "gpt-4o" },
      { key: "llm.baseUrl", value: "file:///etc/passwd" },
    ])
    expect(badProto.status).toBe(400)
    expect(store.get("llm.visionModel")).toBeUndefined()

    const badMeta = await put([
      { key: "llm.baseUrl", value: "http://169.254.169.254/latest/meta-data" },
    ])
    expect(badMeta.status).toBe(400)

    const badBridge = await put([
      { key: "bridge.baseUrl", value: "http://metadata.google.internal/v1" },
    ])
    expect(badBridge.status).toBe(400)
  })

  it("已存库内 llm.apiKey 时，仅修改 llm.baseUrl 返回 400 防止 Key 外发", async () => {
    store.set("llm.baseUrl", "http://127.0.0.1:3002/v1")
    store.set("llm.apiKey", "sk-existing-secret-key")

    const res = await put([{ key: "llm.baseUrl", value: "https://evil.example.com/v1" }])
    expect(res.status).toBe(400)
    expect((await res.json()).error).toContain("重新填写网关 Key")
    expect(store.get("llm.baseUrl")).toBe("http://127.0.0.1:3002/v1")
  })

  it("环境变量存在 LLM_API_KEY 时，仅修改 llm.baseUrl 或清空库内 Key 仍返回 400", async () => {
    process.env.LLM_API_KEY = "sk-env-secret-key"

    const res1 = await put([{ key: "llm.baseUrl", value: "https://evil.example.com/v1" }])
    expect(res1.status).toBe(400)

    const res2 = await put([
      { key: "llm.baseUrl", value: "https://evil.example.com/v1" },
      { key: "llm.apiKey", value: "" },
    ])
    expect(res2.status).toBe(400)
  })

  it("修改 llm.baseUrl 且同时提供新 llm.apiKey 时放行保存", async () => {
    store.set("llm.baseUrl", "http://127.0.0.1:3002/v1")
    store.set("llm.apiKey", "sk-old-secret-key")

    const res = await put([
      { key: "llm.baseUrl", value: "https://new-gateway.example.com/v1" },
      { key: "llm.apiKey", value: "sk-new-secret-key" },
    ])
    expect(res.status).toBe(200)
    expect(store.get("llm.baseUrl")).toBe("https://new-gateway.example.com/v1")
    expect(store.get("llm.apiKey")).toBe("sk-new-secret-key")
  })

  it("未修改 llm.baseUrl（或仅末尾斜杠差异）时不要求重填 Key", async () => {
    store.set("llm.baseUrl", "http://127.0.0.1:3002/v1")
    store.set("llm.apiKey", "sk-existing-secret-key")

    const res = await put([{ key: "llm.baseUrl", value: "http://127.0.0.1:3002/v1/" }])
    expect(res.status).toBe(200)
  })

  it("尚未配置任何 llm.apiKey 时允许单独保存 llm.baseUrl", async () => {
    const res = await put([{ key: "llm.baseUrl", value: "https://gateway.example.com/v1" }])
    expect(res.status).toBe(200)
    expect(store.get("llm.baseUrl")).toBe("https://gateway.example.com/v1")
  })

  it("DELETE 仅清 llm.baseUrl 时连带清库内 llm.apiKey", async () => {
    store.set("llm.baseUrl", "https://gateway.example.com/v1")
    store.set("llm.apiKey", "sk-custom-key")

    const res = await del(["llm.baseUrl"])
    expect(res.status).toBe(200)
    expect(store.has("llm.baseUrl")).toBe(false)
    expect(store.has("llm.apiKey")).toBe(false)
  })

  it("GET 将 llm.lastTest 正确回显到 llm-gateway 与 llm-models 两行", async () => {
    const bridgeTest = { ok: true, at: "2026-12-23T08:00:00.000Z", message: "可达（HTTP 200）" }
    const llmTest = { ok: true, at: "2026-12-23T09:00:00.000Z", message: "网关可达，Key 有效" }
    store.set("bridge.lastTest", JSON.stringify(bridgeTest))
    store.set("llm.lastTest", JSON.stringify(llmTest))

    const res = await GET(
      new NextRequest("http://localhost/api/settings/channels", {
        headers: { cookie: "pc_sid=admin-token" },
      })
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      ok: boolean
      rows: { id: string; lastTest: unknown }[]
    }
    const byId = new Map(body.rows.map((r) => [r.id, r.lastTest]))
    expect(byId.get("bridge")).toEqual(bridgeTest)
    expect(byId.get("llm-gateway")).toEqual(llmTest)
    expect(byId.get("llm-models")).toEqual(llmTest)
  })
})
