/**
 * proxy → (app) layout 的内部请求头：proxy 验完会话后把角色放进来，
 * layout 直接读，省掉每请求的第二次会话查库（2026-12-21 性能审计 P1-1）。
 * ⛔ 只信 proxy 覆盖后的值：proxy 放行前会先删掉客户端自带的同名头。
 */
export const SESSION_ROLE_HEADER = "x-pcn-role"
