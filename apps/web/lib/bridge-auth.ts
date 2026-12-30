/**
 * NC/LIMS 桥调用方鉴权（2026-12-30）。
 *
 * 桥绑 0.0.0.0 且经 Tailscale 尾网可达，设置 NC_BRIDGE_TOKEN 后所有业务端点
 * 要求 `Authorization: Bearer <token>`（/health 免鉴权）。token 只从环境变量读，
 * 不落库、不进前端、不写日志；未配置时返回空 headers，兼容旧桥。
 */
export function bridgeAuthHeaders(): Record<string, string> {
  const token = (process.env.NC_BRIDGE_TOKEN ?? "").trim()
  return token ? { Authorization: `Bearer ${token}` } : {}
}
