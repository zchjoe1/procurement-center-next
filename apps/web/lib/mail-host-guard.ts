import { lookup as dnsLookup } from "node:dns/promises"
import net from "node:net"

/**
 * IMAP 主机与端口安全校验（防 SSRF：阻止探测本机/内网/云元数据/非 IMAP 端口）。
 *
 * 两层防线：
 * 1) 同步校验（assertSafeImapTarget）：
 *    - 端口只允许标准 IMAP 端口（993 / 143），阻止用邮箱测试/绑定探测 22/6379/18080 等内部端口；
 *    - 经 WHATWG URL 规范化，拦截 127.1 / 0x7f000001 / 2130706433 / 0177.0.0.1 / [::ffff:127.0.0.1]
 *      等变体写法；
 *    - 拒绝回环、RFC1918 私网、链路本地（含 169.254.169.254 云元数据）、CGNAT、组播/保留网段，
 *      以及 localhost / *.local / *.internal / 单段内网主机名。
 * 2) 连接前 DNS 校验（resolveSafeImapTarget）：
 *    - 解析所有 A / AAAA 记录，任一结果命中黑名单立即拒绝；
 *    - 返回已校验的 IP 供 tls.connect 直连（servername 保留原域名做 SNI），防 DNS Rebinding。
 */

export const ALLOWED_IMAP_PORTS = new Set<number>([993, 143])

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
])

const BLOCKED_SUFFIXES = [
  ".localhost",
  ".local",
  ".localdomain",
  ".internal",
  ".home.arpa",
  ".lan",
  ".home",
  ".corp",
  ".intranet",
]

const DOMAIN_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/

export class ImapHostGuardError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ImapHostGuardError"
  }
}

function parseIpv4Number(ip: string): number | null {
  const parts = ip.split(".")
  if (parts.length !== 4) return null
  let value = 0
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    const n = Number(part)
    if (n < 0 || n > 255) return null
    value = ((value << 8) | n) >>> 0
  }
  return value
}

function isBlockedIpv4Number(n: number): boolean {
  const top8 = (n & 0xff000000) >>> 0
  const top10 = (n & 0xffc00000) >>> 0
  const top12 = (n & 0xfff00000) >>> 0
  const top16 = (n & 0xffff0000) >>> 0
  const top24 = (n & 0xffffff00) >>> 0
  const top4 = (n & 0xf0000000) >>> 0

  return (
    top8 === 0x00000000 || // 0.0.0.0/8 本网/未指定
    top8 === 0x0a000000 || // 10.0.0.0/8 RFC1918 私网
    top10 === 0x64400000 || // 100.64.0.0/10 CGNAT / Tailscale
    top8 === 0x7f000000 || // 127.0.0.0/8 回环
    top16 === 0xa9fe0000 || // 169.254.0.0/16 链路本地 / 云元数据
    top12 === 0xac100000 || // 172.16.0.0/12 RFC1918 私网
    top24 === 0xc0000000 || // 192.0.0.0/24 IETF 协议保留
    top24 === 0xc0000200 || // 192.0.2.0/24 TEST-NET-1
    top16 === 0xc0a80000 || // 192.168.0.0/16 RFC1918 私网
    // 注：不拦截 198.18.0.0/15，因为透明代理/Fake-IP DNS（如 Clash/mihomo）常把公网域名解析到此网段。
    top24 === 0xc6336400 || // 198.51.100.0/24 TEST-NET-2
    top24 === 0xcb007100 || // 203.0.113.0/24 TEST-NET-3
    top4 === 0xe0000000 || // 224.0.0.0/4 组播
    top4 === 0xf0000000 // 240.0.0.0/4 保留/广播
  )
}

function parseIpv6Groups(ip: string): number[] | null {
  const lower = ip.toLowerCase()
  const halves = lower.split("::")
  if (halves.length > 2) return null

  const parseSide = (side: string): number[] | null => {
    if (!side) return []
    const tokens = side.split(":")
    const groups: number[] = []
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]
      if (token.includes(".")) {
        // 仅允许尾部嵌入 IPv4（如 ::ffff:127.0.0.1）
        if (i !== tokens.length - 1) return null
        const v4 = parseIpv4Number(token)
        if (v4 === null) return null
        groups.push((v4 >>> 16) & 0xffff, v4 & 0xffff)
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(token)) return null
        groups.push(parseInt(token, 16))
      }
    }
    return groups
  }

  const left = parseSide(halves[0])
  if (!left) return null
  if (halves.length === 1) {
    return left.length === 8 ? left : null
  }
  const right = parseSide(halves[1])
  if (!right) return null
  const missing = 8 - (left.length + right.length)
  if (missing < 1) return null
  return [...left, ...new Array<number>(missing).fill(0), ...right]
}

function isBlockedIpv6Groups(g: number[]): boolean {
  const isAllZero = g.every((x) => x === 0)
  if (isAllZero) return true // ::/128 未指定
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true // ::1/128 回环

  // ::ffff:0:0/96 IPv4 映射地址：拆出低 32 位按 IPv4 黑名单判断
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) {
    const v4 = (((g[6] << 16) | g[7]) >>> 0)
    return isBlockedIpv4Number(v4)
  }
  // ::/96 废弃 IPv4 兼容地址
  if (g.slice(0, 6).every((x) => x === 0)) return true
  // 64:ff9b::/96 NAT64 公共前缀：检查内嵌 IPv4
  if (g[0] === 0x0064 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
    const v4 = (((g[6] << 16) | g[7]) >>> 0)
    return isBlockedIpv4Number(v4)
  }
  // 64:ff9b:1::/48 NAT64 私用前缀
  if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0x0001) return true
  // 100::/64 丢弃前缀
  if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return true
  // 2001:db8::/32 文档地址 / 2001::/32 Teredo
  if (g[0] === 0x2001 && (g[1] === 0x0db8 || g[1] === 0x0000)) return true
  // 2002::/16 6to4：检查内嵌 IPv4
  if (g[0] === 0x2002) {
    const v4 = (((g[1] << 16) | g[2]) >>> 0)
    if (isBlockedIpv4Number(v4)) return true
  }
  // fc00::/7 唯一本地地址（ULA）
  if ((g[0] & 0xfe00) === 0xfc00) return true
  // fe80::/10 链路本地
  if ((g[0] & 0xffc0) === 0xfe80) return true
  // fec0::/10 废弃站点本地
  if ((g[0] & 0xffc0) === 0xfec0) return true
  // ff00::/8 组播
  if ((g[0] & 0xff00) === 0xff00) return true

  return false
}

/** 判断 IP（IPv4 或 IPv6）是否属于禁止连接的回环/内网/保留网段。 */
export function isBlockedIp(ip: string): boolean {
  const stripped = ip.trim().replace(/^\[|\]$/g, "")
  if (!stripped) return true
  // 带区域索引（如 fe80::1%eth0）一律视为链路本地拦截
  if (stripped.includes("%")) return true

  const kind = net.isIP(stripped)
  if (kind === 4) {
    const n = parseIpv4Number(stripped)
    return n === null ? true : isBlockedIpv4Number(n)
  }
  if (kind === 6) {
    const groups = parseIpv6Groups(stripped)
    return groups === null ? true : isBlockedIpv6Groups(groups)
  }
  return false
}

export function validateImapPort(port: unknown, defaultPort = 993): number {
  if (port === undefined || port === null || port === "") {
    if (!ALLOWED_IMAP_PORTS.has(defaultPort)) {
      throw new ImapHostGuardError("不支持的 IMAP 端口（仅允许 993 或 143）")
    }
    return defaultPort
  }
  let num: number
  if (typeof port === "number") {
    num = port
  } else if (typeof port === "string" && /^\d+$/.test(port.trim())) {
    num = Number(port.trim())
  } else {
    throw new ImapHostGuardError("IMAP 端口无效（须为 1–65535 的整数）")
  }
  if (!Number.isInteger(num) || num < 1 || num > 65535) {
    throw new ImapHostGuardError("IMAP 端口无效（须为 1–65535 的整数）")
  }
  if (!ALLOWED_IMAP_PORTS.has(num)) {
    throw new ImapHostGuardError("不支持的 IMAP 端口（仅允许 993 或 143）")
  }
  return num
}

export function assertSafeImapTarget(
  host: unknown,
  port?: unknown,
  defaultPort = 993
): { host: string; port: number } {
  const raw = typeof host === "string" ? host.trim() : ""
  if (!raw) throw new ImapHostGuardError("缺少 IMAP 主机")
  if (raw.length > 253 || /[\s/?#@\\]/.test(raw) || /[\u0000-\u001f\u007f]/.test(raw)) {
    throw new ImapHostGuardError("IMAP 主机格式无效")
  }
  if (raw.includes("%")) {
    throw new ImapHostGuardError("禁止连接内网或回环地址")
  }

  const unbracketed =
    raw.startsWith("[") && raw.endsWith("]") ? raw.slice(1, -1) : raw
  const urlHost = unbracketed.includes(":") ? `[${unbracketed}]` : unbracketed

  let parsed: URL
  try {
    parsed = new URL(`http://${urlHost}`)
  } catch {
    throw new ImapHostGuardError("IMAP 主机格式无效")
  }
  // 防止在 host 中夹带 :port 或 user@host
  if (parsed.port || parsed.username || parsed.password || parsed.pathname !== "/") {
    throw new ImapHostGuardError("IMAP 主机格式无效")
  }

  const normalized = parsed.hostname
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "")
    .toLowerCase()
  if (!normalized) throw new ImapHostGuardError("IMAP 主机格式无效")

  if (net.isIP(normalized)) {
    if (isBlockedIp(normalized)) {
      throw new ImapHostGuardError("禁止连接内网或回环地址")
    }
  } else {
    if (
      BLOCKED_HOSTNAMES.has(normalized) ||
      BLOCKED_SUFFIXES.some((suffix) => normalized.endsWith(suffix)) ||
      !normalized.includes(".")
    ) {
      throw new ImapHostGuardError("禁止连接内网或回环地址")
    }
    if (!DOMAIN_RE.test(normalized)) {
      throw new ImapHostGuardError("IMAP 主机格式无效")
    }
  }

  const safePort = validateImapPort(port, defaultPort)
  return { host: normalized, port: safePort }
}

export type DnsLookupAll = (
  hostname: string,
  options: { all: true; verbatim: true }
) => Promise<Array<{ address: string; family: number }>>

export async function resolveSafeImapTarget(
  host: unknown,
  port?: unknown,
  opts: {
    defaultPort?: number
    lookup?: DnsLookupAll
    /** 为 true 时 DNS 暂不可解（如离线/单测环境）不阻断；但只要解出内网 IP 仍坚决拦截。 */
    allowUnresolved?: boolean
  } = {}
): Promise<{ host: string; address: string; port: number; family?: number }> {
  const target = assertSafeImapTarget(host, port, opts.defaultPort ?? 993)
  const ipKind = net.isIP(target.host)
  if (ipKind) {
    return {
      host: target.host,
      address: target.host,
      port: target.port,
      family: ipKind,
    }
  }

  const lookupFn: DnsLookupAll = opts.lookup ?? dnsLookup
  let records: Array<{ address: string; family: number }>
  try {
    records = await lookupFn(target.host, { all: true, verbatim: true })
  } catch (error) {
    if (opts.allowUnresolved) {
      return { host: target.host, address: target.host, port: target.port }
    }
    throw error
  }
  if (!records.length) {
    if (opts.allowUnresolved) {
      return { host: target.host, address: target.host, port: target.port }
    }
    throw new Error("ENOTFOUND: 主机名解析失败")
  }
  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new ImapHostGuardError("禁止连接内网或回环地址")
    }
  }
  return {
    host: target.host,
    address: records[0].address,
    port: target.port,
    family: records[0].family,
  }
}
