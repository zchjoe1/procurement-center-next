import { beforeEach, describe, expect, it, vi } from "vitest"

// channel-config 直接依赖 prisma。单测里用内存 Map 模拟 app_setting，
// 只验证「库内覆盖 → 环境变量 → 默认值」的解析顺序与读写语义。
const store = new Map<string, { key: string; value: string; updatedAt: Date }>()

// ensureAppSettingTable 的建表调用观测（工厂外变量，供用例断言/注入失败）。
let rawCalls = 0
let rawShouldFail = false

vi.mock("@/lib/db", () => ({
  prisma: {
    $executeRawUnsafe: async () => {
      rawCalls++
      if (rawShouldFail) throw new Error("Unable to open the database file")
      return 0
    },
    appSetting: {
      findUnique: async ({ where }: { where: { key: string } }) =>
        store.get(where.key) ?? null,
      deleteMany: async ({ where }: { where: { key?: string | { in?: string[] } } }) => {
        const filter = where.key
        const keys =
          typeof filter === "string" ? [filter] : Array.isArray(filter?.in) ? filter!.in! : []
        let count = 0
        for (const key of keys) if (store.delete(key)) count++
        return { count }
      },
      update: async ({
        where,
        data,
      }: {
        where: { key: string }
        data: { value: string }
      }) => {
        const existing = store.get(where.key)
        if (!existing) throw new Error("not found")
        existing.value = data.value
        existing.updatedAt = new Date()
        return existing
      },
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { key: string }
        create: { key: string; value: string }
        update: { value: string }
      }) => {
        const existing = store.get(where.key)
        if (existing) {
          existing.value = update.value
          existing.updatedAt = new Date()
          return existing
        }
        const row = { key: where.key, value: create.value, updatedAt: new Date() }
        store.set(where.key, row)
        return row
      },
    },
  },
}))

import {
  clearChannelKeys,
  getChannel,
  getLastTest,
  isMaskedValue,
  maskSecret,
  setChannelValue,
  setLastTest,
} from "./channel-config"

beforeEach(() => {
  store.clear()
  delete process.env.NC_BRIDGE_URL
  delete process.env.LLM_BASE_URL
  delete process.env.LLM_API_KEY
})

describe("通道配置解析顺序", () => {
  it("无库无环境变量时用代码默认值", async () => {
    const res = await getChannel("llm.baseUrl")
    expect(res.value).toBe("http://127.0.0.1:3002/v1")
    expect(res.source).toBe("default")
  })

  it("有环境变量且无库内覆盖时用环境变量", async () => {
    process.env.NC_BRIDGE_URL = "http://10.0.0.9:18080"
    const res = await getChannel("bridge.baseUrl")
    expect(res.value).toBe("http://10.0.0.9:18080")
    expect(res.source).toBe("env")
  })

  it("库内覆盖优先于环境变量", async () => {
    process.env.NC_BRIDGE_URL = "http://10.0.0.9:18080"
    await setChannelValue("bridge.baseUrl", "http://10.0.0.8:18080")
    const res = await getChannel("bridge.baseUrl")
    expect(res.value).toBe("http://10.0.0.8:18080")
    expect(res.source).toBe("db")
  })

  it("空串覆盖等于清除，退回环境变量", async () => {
    process.env.NC_BRIDGE_URL = "http://10.0.0.9:18080"
    await setChannelValue("bridge.baseUrl", "http://10.0.0.8:18080")
    await setChannelValue("bridge.baseUrl", "")
    const res = await getChannel("bridge.baseUrl")
    expect(res.value).toBe("http://10.0.0.9:18080")
    expect(res.source).toBe("env")
  })

  it("覆盖值会 trim 首尾空白", async () => {
    await setChannelValue("bridge.baseUrl", "  http://10.0.0.7:18080  ")
    const res = await getChannel("bridge.baseUrl")
    expect(res.value).toBe("http://10.0.0.7:18080")
  })

  it("clearChannelKeys 批量删除", async () => {
    await setChannelValue("llm.apiKey", "sk-test")
    await setChannelValue("llm.baseUrl", "http://x/v1")
    await clearChannelKeys(["llm.apiKey", "llm.baseUrl"])
    expect((await getChannel("llm.apiKey")).source).toBe("default")
    expect((await getChannel("llm.baseUrl")).source).toBe("default")
  })
})

describe("机密加密落库", () => {
  it("llm.apiKey 库内存密文，读出是明文", async () => {
    await setChannelValue("llm.apiKey", "sk-secret-value-1234")
    const raw = store.get("llm.apiKey")?.value ?? ""
    expect(raw.startsWith("enc:v1:")).toBe(true)
    expect(raw).not.toContain("sk-secret-value-1234")
    expect((await getChannel("llm.apiKey")).value).toBe("sk-secret-value-1234")
  })

  it("历史明文值读出照常，并顺手加密回写", async () => {
    store.set("llm.apiKey", { key: "llm.apiKey", value: "sk-legacy-plain", updatedAt: new Date() })
    expect((await getChannel("llm.apiKey")).value).toBe("sk-legacy-plain")
    await new Promise((r) => setTimeout(r, 10))
    expect(store.get("llm.apiKey")?.value.startsWith("enc:v1:")).toBe(true)
  })
})

describe("机密脱敏", () => {
  it("maskSecret 只露尾 4 位", () => {
    expect(maskSecret("sk-1234567890abcd")).toBe("•".repeat(12) + "abcd")
    expect(maskSecret("")).toBe("")
  })

  it("isMaskedValue 识别掩码占位", () => {
    expect(isMaskedValue(maskSecret("sk-secret"))).toBe(true)
    expect(isMaskedValue("sk-secret")).toBe(false)
  })
})

describe("探活结果持久化", () => {
  it("写入后可读回，坏 JSON 返回 null", async () => {
    expect(await getLastTest("bridge")).toBeNull()
    await setLastTest("bridge", { ok: true, at: "2026-12-04T05:00:00.000Z", message: "可达" })
    expect(await getLastTest("bridge")).toEqual({
      ok: true,
      at: "2026-12-04T05:00:00.000Z",
      message: "可达",
    })
    store.set("llm.lastTest", { key: "llm.lastTest", value: "{broken", updatedAt: new Date() })
    expect(await getLastTest("llm")).toBeNull()
  })
})

describe("幂等建表（生产镜像无 prisma CLI，部署不能手工补表）", () => {
  beforeEach(() => {
    rawCalls = 0
    rawShouldFail = false
    vi.resetModules()
  })

  it("进程内只建一次表，读写不受影响", async () => {
    const mod = await import("./channel-config")
    await mod.getChannel("llm.baseUrl")
    await mod.setChannelValue("llm.baseUrl", "http://x/v1")
    await mod.getLastTest("bridge")
    expect(rawCalls).toBe(1)
    expect((await mod.getChannel("llm.baseUrl")).source).toBe("db")
  })

  it("建表失败不阻断读写，下次调用自动重试", async () => {
    rawShouldFail = true
    const mod = await import("./channel-config")
    // 不应 throw；解析走 env/默认照常
    expect((await mod.getChannel("llm.baseUrl")).source).toBe("default")
    expect(rawCalls).toBe(1)
    // 失败清了缓存 → 下次重试成功
    rawShouldFail = false
    await mod.getChannel("llm.baseUrl")
    expect(rawCalls).toBe(2)
  })
})
