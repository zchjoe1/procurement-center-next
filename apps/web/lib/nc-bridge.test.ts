import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  assertNotTruncated,
  bridgeBase,
  bridgeGet,
  columnIndex,
  toKg,
  type BridgeTable,
} from "./nc-bridge"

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

function table(overrides: Partial<BridgeTable> = {}): BridgeTable {
  return {
    total: 2,
    columns: ["col0", "col1", "col2"],
    zh_columns: ["部门", "物料编码", "物料名称"],
    rows: [],
    ...overrides,
  }
}

const origToken = process.env.NC_BRIDGE_TOKEN

beforeEach(() => {
  getChannelValue.mockReset()
  lookup.mockReset().mockResolvedValue([{ address: "10.0.0.9", family: 4 }])
  vi.stubGlobal("fetch", vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
  if (origToken === undefined) delete process.env.NC_BRIDGE_TOKEN
  else process.env.NC_BRIDGE_TOKEN = origToken
})

describe("bridgeBase", () => {
  it("读到配置返回地址", async () => {
    getChannelValue.mockResolvedValue("http://bridge.local:18080")
    await expect(bridgeBase()).resolves.toBe("http://bridge.local:18080")
  })

  it("空串返回 null", async () => {
    getChannelValue.mockResolvedValue("")
    await expect(bridgeBase()).resolves.toBeNull()
  })
})

describe("bridgeGet", () => {
  it("未配置桥地址时抛错且不发请求", async () => {
    getChannelValue.mockResolvedValue("")
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    await expect(bridgeGet("/inventory")).rejects.toThrow("未配置 NC/LIMS 桥地址")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("成功返回 JSON", async () => {
    getChannelValue.mockResolvedValue("http://bridge.local:18080")
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: 1 }), { status: 200 })
    )
    vi.stubGlobal("fetch", fetchMock)

    await expect(bridgeGet<{ ok: number }>("/inventory")).resolves.toEqual({ ok: 1 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("http://bridge.local:18080/inventory")
    expect(init.cache).toBe("no-store")
    expect(init.redirect).toBe("error")
    expect(init.headers).toEqual({})
  })

  it("配置 NC_BRIDGE_TOKEN 时带上 Bearer 鉴权头", async () => {
    process.env.NC_BRIDGE_TOKEN = "bridge-secret"
    getChannelValue.mockResolvedValue("http://bridge.local:18080")
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: 1 }), { status: 200 })
    )
    vi.stubGlobal("fetch", fetchMock)

    await expect(bridgeGet("/inventory")).resolves.toEqual({ ok: 1 })
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ Authorization: "Bearer bridge-secret" })
  })

  it("前两次失败第三次成功，默认重试 3 次", async () => {
    getChannelValue.mockResolvedValue("http://bridge.local:18080")
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("busy", { status: 504 }))
      .mockRejectedValueOnce(new Error("ECONNRESET"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: 1 }), { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)

    await expect(bridgeGet("/inventory")).resolves.toEqual({ ok: 1 })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it("全部失败时抛出最后一次 HTTP 错误", async () => {
    getChannelValue.mockResolvedValue("http://bridge.local:18080")
    const fetchMock = vi.fn().mockResolvedValue(new Response("boom", { status: 500 }))
    vi.stubGlobal("fetch", fetchMock)

    await expect(bridgeGet("/inventory", 1000, 2)).rejects.toThrow(
      "NC/LIMS 桥 /inventory 返回 HTTP 500"
    )
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("非 Error 抛出值也会包装成 Error", async () => {
    getChannelValue.mockResolvedValue("http://bridge.local:18080")
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue("plain-string"))

    await expect(bridgeGet("/inventory", 1000, 1)).rejects.toThrow("plain-string")
  })

  it("桥地址解析到云元数据 IP 时拦截且不发请求", async () => {
    getChannelValue.mockResolvedValue("http://evil.nip.io:18080")
    lookup.mockResolvedValueOnce([{ address: "169.254.169.254", family: 4 }])
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    await expect(bridgeGet("/inventory")).rejects.toThrow("禁止指向")
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe("columnIndex", () => {
  it("优先按中文列名匹配", () => {
    expect(columnIndex(table(), ["物料名称", "部门"])).toEqual([2, 0])
  })

  it("没有中文列名时退回英文字段名", () => {
    const payload: BridgeTable = {
      columns: ["a", "b"],
      zh_columns: [],
      rows: [],
    }
    expect(columnIndex(payload, ["b"])).toEqual([1])
  })

  it("中英文列数不一致时抛错", () => {
    const payload = table({ columns: ["a", "b"] })
    expect(() => columnIndex(payload, ["部门"])).toThrow("数量不符")
  })

  it("缺列抛错，拒绝位置兜底", () => {
    expect(() => columnIndex(table(), ["不存在"])).toThrow("NC 桥缺列「不存在」")
  })

  it("列名重复命中抛错", () => {
    const payload: BridgeTable = {
      columns: ["x", "x"],
      zh_columns: ["同名", "同名"],
      rows: [],
    }
    expect(() => columnIndex(payload, ["同名"])).toThrow("命中 2 次")
  })
})

describe("toKg", () => {
  it("吨字符串换算成千克整数", () => {
    expect(toKg("1.234")).toBe(1234)
    expect(toKg("0.0005")).toBe(1)
  })

  it("去千分位与空白", () => {
    expect(toKg(" 1,234.5 ")).toBe(1234500)
  })

  it("空值与非法值归 0", () => {
    expect(toKg("")).toBe(0)
    expect(toKg(null)).toBe(0)
    expect(toKg(undefined)).toBe(0)
    expect(toKg("abc")).toBe(0)
    expect(toKg("Infinity")).toBe(0)
  })

  it("数字输入同样换算", () => {
    expect(toKg(2)).toBe(2000)
    expect(toKg(0)).toBe(0)
  })
})

describe("assertNotTruncated", () => {
  it("truncated=true 时抛错", () => {
    expect(() =>
      assertNotTruncated(table({ truncated: true, total: 100 }), 50, "/inventory")
    ).toThrow("被 limit 截断")
  })

  it("truncated 缺失且 total 与实际不符时抛错", () => {
    expect(() => assertNotTruncated(table({ total: 10 }), 8, "/rawmat")).toThrow(
      "返回不完整"
    )
  })

  it("truncated=false 时不再用 total 断言", () => {
    expect(() =>
      assertNotTruncated(table({ truncated: false, total: 10 }), 8, "/rawmat")
    ).not.toThrow()
  })

  it("实际 0 行时抛错，防止清空数据", () => {
    expect(() =>
      assertNotTruncated(table({ total: 0, truncated: false }), 0, "/inventory")
    ).toThrow("返回 0 行")
  })

  it("正常情况通过", () => {
    expect(() =>
      assertNotTruncated(table({ total: 2, truncated: false }), 2, "/inventory")
    ).not.toThrow()
  })
})
