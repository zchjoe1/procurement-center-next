/**
 * proxy → (app) layout 的内部请求头：proxy 验完会话后把角色与账号显示信息放进来，
 * layout 直接读，省掉每请求的第二次会话查库（2026-12-21 性能审计 P1-1）。
 * ⛔ 只信 proxy 覆盖后的值：proxy 放行前会先删掉客户端自带的同名头。
 * 姓名/账号可能含中文，HTTP 头只能放 ASCII，统一 encodeURIComponent 编码，读取时 decode。
 */
export const SESSION_ROLE_HEADER = "x-pcn-role"
export const SESSION_NAME_HEADER = "x-pcn-user-name"
export const SESSION_USERNAME_HEADER = "x-pcn-user-username"

/** 全部内部会话头；proxy 放行前逐个删掉客户端自带的同名头。 */
export const SESSION_HEADERS = [
  SESSION_ROLE_HEADER,
  SESSION_NAME_HEADER,
  SESSION_USERNAME_HEADER,
] as const

export interface SessionProfile {
  role: string | null
  name: string
  username: string
}

function decodeHeader(value: string | null): string {
  if (!value) return ""
  try {
    return decodeURIComponent(value)
  } catch {
    return ""
  }
}

/** layout 侧读取：缺头/坏值回退为空，由调用方决定是否回退查会话。 */
export function readSessionProfile(
  getHeader: (name: string) => string | null
): SessionProfile {
  return {
    role: getHeader(SESSION_ROLE_HEADER) || null,
    name: decodeHeader(getHeader(SESSION_NAME_HEADER)),
    username: decodeHeader(getHeader(SESSION_USERNAME_HEADER)),
  }
}
