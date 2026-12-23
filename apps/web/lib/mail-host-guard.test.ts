// @vitest-environment node
import { describe, expect, it } from "vitest"

import {
  ImapHostGuardError,
  assertSafeImapTarget,
  isBlockedIp,
  resolveSafeImapTarget,
  validateImapPort,
} from "./mail-host-guard"

describe("mail-host-guard IP 黑名单", () => {
  it("拦截回环、RFC1918 内网、链路本地、云元数据、CGNAT、组播与保留 IPv4", () => {
    const blocked = [
      "0.0.0.0",
      "0.1.2.3",
      "10.0.0.1",
      "10.255.255.254",
      "100.64.0.1",
      "100.127.255.254",
      "127.0.0.1",
      "127.0.0.2",
      "127.255.255.254",
      "169.254.169.254",
      "172.16.0.1",
      "172.31.255.254",
      "192.0.0.1",
      "192.0.2.1",
      "192.168.0.1",
      "192.168.1.48",
      "198.51.100.1",
      "203.0.113.1",
      "224.0.0.1",
      "240.0.0.1",
      "255.255.255.255",
    ]
    for (const ip of blocked) {
      expect(isBlockedIp(ip), `expected ${ip} to be blocked`).toBe(true)
    }
  })

  it("拦截 IPv6 回环、未指定、ULA、链路本地、IPv4 映射内网、NAT64 内网与带 zone 地址", () => {
    const blocked = [
      "::",
      "::1",
      "[::1]",
      "::ffff:127.0.0.1",
      "::ffff:7f00:1",
      "::ffff:10.0.0.5",
      "::ffff:169.254.169.254",
      "::ffff:192.168.1.1",
      "64:ff9b::127.0.0.1",
      "64:ff9b::10.0.0.1",
      "fc00::1",
      "fd12:3456:789a::1",
      "fe80::1",
      "fe80::1%eth0",
      "fec0::1",
      "ff02::1",
      "2001:db8::1",
      "2002:7f00:0001::1",
    ]
    for (const ip of blocked) {
      expect(isBlockedIp(ip), `expected ${ip} to be blocked`).toBe(true)
    }
  })

  it("放行公网 IPv4 与 IPv6（含公网 IPv4 映射）", () => {
    const allowed = [
      "1.1.1.1",
      "8.8.8.8",
      "14.18.175.202",
      "172.15.255.255",
      "172.32.0.1",
      "100.63.255.255",
      "100.128.0.1",
      "2606:4700:4700::1111",
      "::ffff:8.8.8.8",
    ]
    for (const ip of allowed) {
      expect(isBlockedIp(ip), `expected ${ip} to be allowed`).toBe(false)
    }
  })
})

describe("mail-host-guard 主机与端口校验", () => {
  it("放行公网 IMAP 域名与 993/143 端口", () => {
    expect(assertSafeImapTarget("imap.qq.com", 993)).toEqual({
      host: "imap.qq.com",
      port: 993,
    })
    expect(assertSafeImapTarget("IMAP.163.COM.", "143")).toEqual({
      host: "imap.163.com",
      port: 143,
    })
    expect(assertSafeImapTarget("imap.exmail.qq.com")).toEqual({
      host: "imap.exmail.qq.com",
      port: 993,
    })
  })

  it("拦截回环/内网主机名、单段主机名与 IPv4 混淆写法", () => {
    const badHosts = [
      "localhost",
      "LOCALHOST.",
      "sub.localhost",
      "127.0.0.1",
      "127.1",
      "0177.0.0.1",
      "0x7f000001",
      "2130706433",
      "0.0.0.0",
      "[::1]",
      "::1",
      "[::ffff:127.0.0.1]",
      "10.0.0.1",
      "172.16.0.5",
      "192.168.1.5",
      "169.254.169.254",
      "host.docker.internal",
      "metadata.google.internal",
      "printer.local",
      "mail.localdomain",
      "nas.lan",
      "redis",
      "db",
      "imap.qq.com:18080",
      "user@imap.qq.com",
      "imap.qq.com/path",
    ]
    for (const host of badHosts) {
      expect(() => assertSafeImapTarget(host, 993), `expected ${host} to throw`).toThrow(
        ImapHostGuardError
      )
    }
  })

  it("拦截非法端口与非 IMAP 端口（防止内网/常用服务端口探测）", () => {
    const badPorts: unknown[] = [0, -1, 22, 80, 443, 3000, 3306, 6379, 8080, 18080, 65536, 993.5, "22", "abc"]
    for (const port of badPorts) {
      expect(() => validateImapPort(port), `expected port ${String(port)} to throw`).toThrow(
        ImapHostGuardError
      )
    }
  })

  it("DNS 解析结果任一命中的内网/回环 IP 一律拦截，公网解析返回安全 IP", async () => {
    await expect(
      resolveSafeImapTarget("evil.example.com", 993, {
        lookup: async () => [{ address: "127.0.0.1", family: 4 }],
      })
    ).rejects.toThrow(ImapHostGuardError)

    await expect(
      resolveSafeImapTarget("mixed.example.com", 993, {
        lookup: async () => [
          { address: "1.1.1.1", family: 4 },
          { address: "192.168.1.1", family: 4 },
        ],
      })
    ).rejects.toThrow(ImapHostGuardError)

    await expect(
      resolveSafeImapTarget("v6.example.com", 993, {
        lookup: async () => [{ address: "::1", family: 6 }],
      })
    ).rejects.toThrow(ImapHostGuardError)

    const ok = await resolveSafeImapTarget("imap.qq.com", 993, {
      lookup: async () => [{ address: "14.18.175.202", family: 4 }],
    })
    expect(ok).toEqual({
      host: "imap.qq.com",
      address: "14.18.175.202",
      port: 993,
      family: 4,
    })
  })
})
