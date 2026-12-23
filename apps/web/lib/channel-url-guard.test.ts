import { describe, expect, it } from "vitest"

import {
  normalizeComparableBaseUrl,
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
