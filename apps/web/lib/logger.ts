/**
 * 进程内日志出口（2026-12-21）。
 *
 * 全站既有约定是直接 console.*，不引第三方日志库；这里只统一入口，
 * 让 scheduler 这类长驻进程日志能在测试环境静默，也为后续接入落盘留个口子。
 * ⛔ 不落盘：logs/ 不在生产 volume，需要留痕的业务审计请写 data_trust_log。
 */
const silent = process.env.NODE_ENV === "test"

export const logger = {
  info: (...args: unknown[]) => {
    if (!silent) console.info(...args)
  },
  warn: (...args: unknown[]) => {
    console.warn(...args)
  },
  error: (...args: unknown[]) => {
    console.error(...args)
  },
}
