/**
 * 只读数据接口的浏览器缓存口径（2026-12-21 性能审计 P2-5）。
 *
 * 之前全部 no-store，浏览器/网关一个字节都不缓存，刷新即回源。
 * 这里只给「可容忍分钟级陈旧、写后读不依赖即时刷新」的 GET 用：
 * - private：只允许浏览器缓存，共享反代不缓存（接口按登录态出数）；
 * - 写接口、鉴权/账号/设置/台账/质量明细等写后读敏感的接口继续 no-store。
 */
export const PRIVATE_SHORT_CACHE =
  "private, max-age=60, stale-while-revalidate=240"
/** 基础数据（标准清单等）改动频率更低，SWR 给长一点。 */
export const PRIVATE_STEADY_CACHE =
  "private, max-age=60, stale-while-revalidate=300"
export const NO_STORE = "no-store"
