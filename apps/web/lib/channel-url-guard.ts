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
  | { ok: false; error: string }

export function validateChannelBaseUrl(raw: string, label = "通道地址"): ChannelUrlValidation {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { ok: false, error: `${label}不能为空` }
  }
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) {
    return { ok: false, error: `${label}包含非法空白或控制字符` }
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { ok: false, error: `${label}格式无效，请填写合法的 http(s) 地址` }
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: `${label}仅支持 http:// 或 https:// 协议` }
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: `${label}不能包含用户名或密码` }
  }
  if (parsed.search || parsed.hash) {
    return { ok: false, error: `${label}不能包含查询参数或锚点` }
  }

  const hostname = parsed.hostname
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "")
    .toLowerCase()
  if (!hostname || hostname.includes("%")) {
    return { ok: false, error: `${label}主机名无效` }
  }
  if (BLOCKED_METADATA_HOSTS.has(hostname)) {
    return { ok: false, error: `${label}禁止指向云元数据地址` }
  }

  const ipKind = net.isIP(hostname)
  if (ipKind === 4) {
    const v4 = parseIpv4Number(hostname)
    if (v4 === null || isBlockedChannelIpv4(v4)) {
      return { ok: false, error: `${label}禁止指向链路本地或云元数据地址` }
    }
  } else if (ipKind === 6) {
    const groups = parseIpv6Groups(hostname)
    if (groups === null || isBlockedChannelIpv6(groups)) {
      return { ok: false, error: `${label}禁止指向链路本地或云元数据地址` }
    }
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, "")
  return { ok: true, normalized: `${parsed.origin}${cleanPath}` }
}

/** 用于比较两个 baseUrl 是否指向同一端点（忽略末尾斜杠与协议/域名大小写）。 */
export function normalizeComparableBaseUrl(raw: string): string {
  const checked = validateChannelBaseUrl(raw)
  if (checked.ok) return checked.normalized
  return raw.trim().replace(/\/+$/, "")
}
