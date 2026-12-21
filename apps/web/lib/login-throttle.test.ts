import { beforeEach, describe, expect, it } from "vitest"

import {
  LOGIN_THROTTLE,
  clearFailures,
  lockedSeconds,
  recordFailure,
  resetLoginThrottle,
  throttleKey,
} from "./login-throttle"

const T0 = 1_700_000_000_000

beforeEach(() => {
  resetLoginThrottle()
})

describe("throttleKey", () => {
  it("用户名去空白并转小写，IP 去空白", () => {
    expect(throttleKey("  Admin ", " 10.0.0.1 ")).toBe("admin|10.0.0.1")
  })

  it("空值不抛错", () => {
    expect(throttleKey("", "")).toBe("|")
  })
})

describe("recordFailure / lockedSeconds", () => {
  it("未达到 5 次失败不锁，返回 0", () => {
    const key = "u|1.1.1.1"
    for (let i = 0; i < 4; i++) {
      expect(recordFailure(key, T0 + i)).toBe(0)
    }
    expect(lockedSeconds(key, T0 + 10)).toBe(0)
  })

  it("第 5 次失败锁 5 分钟", () => {
    const key = "u|1.1.1.1"
    for (let i = 0; i < 4; i++) recordFailure(key, T0)
    expect(recordFailure(key, T0)).toBe(LOGIN_THROTTLE.BASE_LOCK_MS / 1000)
    expect(lockedSeconds(key, T0 + 60_000)).toBe(240)
  })

  it("锁定到期后 unlocked，再失败 5 次锁 10 分钟，逐次翻倍且封顶 30 分钟", () => {
    const key = "u|1.1.1.1"
    let now = T0
    const lockOnce = () => {
      for (let i = 0; i < 5; i++) recordFailure(key, now)
      return lockedSeconds(key, now)
    }
    expect(lockOnce()).toBe(300)
    now += 5 * 60 * 1000 + 1
    expect(lockedSeconds(key, now)).toBe(0)
    expect(lockOnce()).toBe(600)
    now += 10 * 60 * 1000 + 1
    expect(lockOnce()).toBe(1200)
    now += 20 * 60 * 1000 + 1
    expect(lockOnce()).toBe(1800)
    now += 30 * 60 * 1000 + 1
    expect(lockOnce()).toBe(1800)
  })

  it("不同 key 互不影响", () => {
    for (let i = 0; i < 5; i++) recordFailure("a|1.1.1.1", T0)
    expect(lockedSeconds("a|1.1.1.1", T0)).toBe(300)
    expect(lockedSeconds("a|2.2.2.2", T0)).toBe(0)
  })
})

describe("clearFailures / resetLoginThrottle", () => {
  it("成功登录后清零失败计数与锁定", () => {
    const key = "u|1.1.1.1"
    for (let i = 0; i < 5; i++) recordFailure(key, T0)
    expect(lockedSeconds(key, T0)).toBe(300)
    clearFailures(key)
    expect(lockedSeconds(key, T0)).toBe(0)
    // 清零后重新数 4 次仍不锁
    for (let i = 0; i < 4; i++) expect(recordFailure(key, T0)).toBe(0)
  })

  it("resetLoginThrottle 清空全部计数", () => {
    for (let i = 0; i < 5; i++) recordFailure("a|1.1.1.1", T0)
    for (let i = 0; i < 5; i++) recordFailure("b|1.1.1.1", T0)
    resetLoginThrottle()
    expect(lockedSeconds("a|1.1.1.1", T0)).toBe(0)
    expect(lockedSeconds("b|1.1.1.1", T0)).toBe(0)
  })
})
