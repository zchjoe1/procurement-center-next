import type { NextRequest } from "next/server"

/**
 * 客户端 IP：仅当部署在可信反代之后（AUTH_TRUST_PROXY=1）才采信转发头，
 * 否则统一归为 "direct"，防止客户端伪造 X-Forwarded-For / X-Real-IP 绕过限速。
 */
export function clientIp(request: NextRequest | Request): string {
  if (String(process.env.AUTH_TRUST_PROXY ?? "").trim() !== "1") return "direct"
  const xff = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim()
  if (xff) return xff
  const real = request.headers.get("x-real-ip")?.trim()
  return real || "direct"
}
