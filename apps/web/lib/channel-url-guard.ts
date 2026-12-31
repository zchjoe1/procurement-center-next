import { lookup as dnsLookup } from "node:dns/promises"
import net from "node:net"

/**
 * 外部通道地址（llm.baseUrl / bridge.baseUrl）URL 校验。
 *
 * 注意：本项目部署在局域网/NAS，数据桥（127.0.0.1:18080 / 内网 IP）与本地 New API 网关
 * （127.0.0.1:3002/v1 / 内网 IP）均为合法业务地址，因此允许回环与 RFC1918 私网；
 * 但必须强制：
 * 1) 仅允许 http: / https: 协议；
 * 2) 禁止 URL 内嵌用户名/密码、查询参数或片段（防止路径/凭据混淆）；
 * 3) 拦截未指定地址（0.0.0.0 / ::）、链路本地与云元数据端点（169.254.0.0/16、
 *    100.100.100.200、fe80::/10、fd00:ec2::254、metadata.google.internal 等，含 IPv4 映射 IPv6）。
 */

const BLOCKED_METADATA_HOSTS = new Set([
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
  "metadata.azure.com",
])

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

function isBlockedChannelIpv4(n: number): boolean {
  const top8 = (n & 0xff000000) >>> 0
  const top16 = (n & 0xffff0000) >>> 0
  return (
    top8 === 0x00000000 || // 0.0.0.0/8 未指定
    top16 === 0xa9fe0000 || // 169.254.0.0/16 链路本地 / 云元数据 (AWS/GCP/Azure/阿里云)
    n === 0x646464c8 // 100.100.100.200 阿里云 ECS 元数据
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
  if (halves.length === 1) return left.length === 8 ? left : null
  const right = parseSide(halves[1])
  if (!right) return null
  const missing = 8 - (left.length + right.length)
  if (missing < 1) return null
  return [...left, ...new Array<number>(missing).fill(0), ...right]
}

function isBlockedChannelIpv6(g: number[]): boolean {
  // ::/128 未指定
  if (g.every((x) => x === 0)) return true
  // fe80::/10 链路本地
  if ((g[0] & 0xffc0) === 0xfe80) return true
  // fd00:ec2::254 AWS IPv6 IMDS
  if (
    g[0] === 0xfd00 &&
    g[1] === 0x0ec2 &&
    g[2] === 0 &&
    g[3] === 0 &&
    g[4] === 0 &&
    g[5] === 0 &&
    g[6] === 0 &&
    g[7] === 0x0254
  ) {
    return true
  }
  // ::ffff:0:0/96 IPv4 映射地址
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) {
    const v4 = ((g[6] << 16) | g[7]) >>> 0
    return isBlockedChannelIpv4(v4)
  }
  // 64:ff9b::/96 NAT64
  if (g[0] === 0x0064 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
    const v4 = ((g[6] << 16) | g[7]) >>> 0
    return isBlockedChannelIpv4(v4)
  }
  // 2002::/16 6to4
  if (g[0] === 0x2002) {
    const v4 = ((g[1] << 16) | g[2]) >>> 0
    return isBlockedChannelIpv4(v4)
  }
  return false
}

export type ChannelUrlValidation =
  | { ok: true; normalized: string }
  | { ok: false; error: string; reason?: "invalid" | "blocked" | "dns" }

export type ChannelDnsLookupAll = (
  hostname: string,
  options: { all: true; verbatim: true }
) => Promise<Array<{ address: string; family: number }>>

/** 判断 IP（IPv4 或 IPv6）是否属于通道禁止连接的未指定/链路本地/云元数据地址。 */
export function isBlockedChannelIp(ip: string): boolean {
  const stripped = ip.trim().replace(/^\[|\]$/g, "")
  if (!stripped || stripped.includes("%")) return true
  const ipKind = net.isIP(stripped)
  if (ipKind === 4) {
    const v4 = parseIpv4Number(stripped)
    return v4 === null || isBlockedChannelIpv4(v4)
  }
  if (ipKind === 6) {
    const groups = parseIpv6Groups(stripped)
    return groups === null || isBlockedChannelIpv6(groups)
  }
  return false
}

export function validateChannelBaseUrl(raw: string, label = "通道地址"): ChannelUrlValidation {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { ok: false, error: `${label}不能为空`, reason: "invalid" }
  }
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) {
    return { ok: false, error: `${label}包含非法空白或控制字符`, reason: "invalid" }
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { ok: false, error: `${label}格式无效，请填写合法的 http(s) 地址`, reason: "invalid" }
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: `${label}仅支持 http:// 或 https:// 协议`, reason: "invalid" }
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: `${label}不能包含用户名或密码`, reason: "invalid" }
  }
  if (parsed.search || parsed.hash) {
    return { ok: false, error: `${label}不能包含查询参数或锚点`, reason: "invalid" }
  }

  const hostname = parsed.hostname
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "")
    .toLowerCase()
  if (!hostname || hostname.includes("%")) {
    return { ok: false, error: `${label}主机名无效`, reason: "invalid" }
  }
  if (BLOCKED_METADATA_HOSTS.has(hostname)) {
    return { ok: false, error: `${label}禁止指向云元数据地址`, reason: "blocked" }
  }

  const ipKind = net.isIP(hostname)
  if (ipKind === 4 || ipKind === 6) {
    if (isBlockedChannelIp(hostname)) {
      return { ok: false, error: `${label}禁止指向链路本地或云元数据地址`, reason: "blocked" }
    }
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, "")
  return { ok: true, normalized: `${parsed.origin}${cleanPath}` }
}

/**
 * 通道地址连接前纵深校验：在同步 URL/字面 IP 校验基础上执行 DNS 解析，
 * 任一 A / AAAA 记录命中未指定、链路本地或云元数据网段即拒绝（防止域名绕过字面 IP 黑名单）。
 */
export async function resolveSafeChannelBaseUrl(
  raw: string,
  label = "通道地址",
  opts: {
    lookup?: ChannelDnsLookupAll
    /** 为 true 时 DNS 暂不可解（如离线保存/单测）不阻断；但只要解出黑名单 IP 仍坚决拦截。 */
    allowUnresolved?: boolean
  } = {}
): Promise<ChannelUrlValidation> {
  const checked = validateChannelBaseUrl(raw, label)
  if (!checked.ok) return checked

  const parsed = new URL(checked.normalized)
  const hostname = parsed.hostname
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "")
    .toLowerCase()
  if (net.isIP(hostname)) {
    return checked
  }

  const lookupFn: ChannelDnsLookupAll = opts.lookup ?? dnsLookup
  let records: Array<{ address: string; family: number }>
  try {
    records = await lookupFn(hostname, { all: true, verbatim: true })
  } catch {
    if (opts.allowUnresolved) return checked
    return { ok: false, error: `${label}主机名解析失败`, reason: "dns" }
  }
  if (!records.length) {
    if (opts.allowUnresolved) return checked
    return { ok: false, error: `${label}主机名解析失败`, reason: "dns" }
  }
  for (const record of records) {
    if (isBlockedChannelIp(record.address)) {
      return {
        ok: false,
        error: `${label}禁止指向链路本地或云元数据地址`,
        reason: "blocked",
      }
    }
  }
  return checked
}

/** 用于比较两个 baseUrl 是否指向同一端点（忽略末尾斜杠与协议/域名大小写）。 */
export function normalizeComparableBaseUrl(raw: string): string {
  const checked = validateChannelBaseUrl(raw)
  if (checked.ok) return checked.normalized
  return raw.trim().replace(/\/+$/, "")
}
