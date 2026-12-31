import { describe, expect, it, vi } from "vitest"

import {
  normalizeComparableBaseUrl,
  resolveSafeChannelBaseUrl,
  validateChannelBaseUrl,
} from "./channel-url-guard"

describe("validateChannelBaseUrl", () => {
  it("允许合法的 http/https 公网、内网和本地地址", () => {
    expect(validateChannelBaseUrl("http://127.0.0.1:3002/v1/")).toEqual({
      ok: true,
      normalized: "http://127.0.0.1:3002/v1",
    })
    expect(validateChannelBaseUrl("http://10.0.0.9:18080")).toEqual({
      ok: true,
      normalized: "http://10.0.0.9:18080",
    })
    expect(validateChannelBaseUrl("https://api.openai.com/v1")).toEqual({
      ok: true,
      normalized: "https://api.openai.com/v1",
    })
    expect(validateChannelBaseUrl("http://[::1]:3002/v1")).toEqual({
      ok: true,
      normalized: "http://[::1]:3002/v1",
    })
  })

  it("拒绝非 http/https 协议、凭据内嵌、查询串与片段", () => {
    expect(validateChannelBaseUrl("file:///etc/passwd").ok).toBe(false)
    expect(validateChannelBaseUrl("ftp://example.com/v1").ok).toBe(false)
    expect(validateChannelBaseUrl("javascript:alert(1)").ok).toBe(false)
    expect(validateChannelBaseUrl("https://user:pass@example.com/v1").ok).toBe(false)
    expect(validateChannelBaseUrl("https://example.com/v1?a=1").ok).toBe(false)
    expect(validateChannelBaseUrl("https://example.com/v1#frag").ok).toBe(false)
    expect(validateChannelBaseUrl("not-a-url").ok).toBe(false)
  })

  it("拦截云元数据、链路本地与未指定地址（含十进制/十六进制/IPv6映射变体）", () => {
    const blocked = [
      "http://169.254.169.254/latest/meta-data",
      "http://169.254.170.2/v2/credentials",
      "http://2852039166/latest/meta-data", // 169.254.169.254 十进制
      "http://0xa9fea9fe/latest/meta-data", // 169.254.169.254 十六进制
      "http://100.100.100.200/latest/meta-data", // 阿里云元数据
      "http://0.0.0.0:3002/v1",
      "http://[::]:3002/v1",
      "http://[fe80::1]/v1",
      "http://[fd00:ec2::254]/latest/meta-data",
      "http://[::ffff:169.254.169.254]/latest/meta-data",
      "http://[::ffff:100.100.100.200]/latest/meta-data",
      "http://metadata.google.internal/computeMetadata/v1",
      "http://metadata.goog/computeMetadata/v1",
      "http://instance-data/latest/meta-data",
    ]
    for (const url of blocked) {
      expect(validateChannelBaseUrl(url).ok, url).toBe(false)
    }
  })

  it("normalizeComparableBaseUrl 归一化大小写与末尾斜杠", () => {
    expect(normalizeComparableBaseUrl("HTTPS://API.Example.COM/v1/")).toBe(
      normalizeComparableBaseUrl("https://api.example.com/v1")
    )
    expect(normalizeComparableBaseUrl("https://api.example.com/v1")).not.toBe(
      normalizeComparableBaseUrl("https://api.example.com/v2")
    )
  })
})

describe("resolveSafeChannelBaseUrl DNS 校验（F-05）", () => {
  it("拦截解析到云元数据、链路本地或未指定 IP 的域名（含多记录混入）", async () => {
    const badIps = [
      [{ address: "169.254.169.254", family: 4 }],
      [{ address: "100.100.100.200", family: 4 }],
      [{ address: "0.0.0.0", family: 4 }],
      [{ address: "::", family: 6 }],
      [{ address: "fe80::1", family: 6 }],
      [{ address: "fd00:ec2::254", family: 6 }],
      [{ address: "::ffff:169.254.169.254", family: 6 }],
      [
        { address: "10.0.0.9", family: 4 },
        { address: "169.254.169.254", family: 4 },
      ],
    ]
    for (const records of badIps) {
      const res = await resolveSafeChannelBaseUrl("https://evil.nip.io/v1", "网关", {
        lookup: async () => records,
      })
      expect(res.ok, JSON.stringify(records)).toBe(false)
      if (!res.ok) expect(res.reason).toBe("blocked")
    }
  })

  it("允许解析到合法公网或内网/回环 IP 的域名", async () => {
    const res = await resolveSafeChannelBaseUrl("http://bridge.internal:18080/", "桥地址", {
      lookup: async () => [{ address: "10.0.0.9", family: 4 }],
    })
    expect(res).toEqual({ ok: true, normalized: "http://bridge.internal:18080" })
  })

  it("字面量 IP 直接放行且不触发 DNS 查询", async () => {
    const lookup = vi.fn()
    const res = await resolveSafeChannelBaseUrl("http://127.0.0.1:18080", "桥地址", {
      lookup,
    })
    expect(res).toEqual({ ok: true, normalized: "http://127.0.0.1:18080" })
    expect(lookup).not.toHaveBeenCalled()
  })

  it("DNS 解析失败时默认拒绝（reason=dns），allowUnresolved=true 时放行", async () => {
    const failLookup = async () => {
      throw new Error("ENOTFOUND")
    }
    const denied = await resolveSafeChannelBaseUrl("https://nope.example/v1", "网关", {
      lookup: failLookup,
    })
    expect(denied.ok).toBe(false)
    if (!denied.ok) expect(denied.reason).toBe("dns")

    const allowed = await resolveSafeChannelBaseUrl("https://nope.example/v1", "网关", {
      lookup: failLookup,
      allowUnresolved: true,
    })
    expect(allowed).toEqual({ ok: true, normalized: "https://nope.example/v1" })
  })
})
