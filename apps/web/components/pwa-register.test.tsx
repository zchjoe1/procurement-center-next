import { render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { PwaRegister } from "./pwa-register"

const register = vi.fn()
const addEventListener = vi.fn()
const removeEventListener = vi.fn()

function stubServiceWorker() {
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { controller: null, register, addEventListener, removeEventListener },
  })
}

beforeEach(() => {
  register.mockReset().mockResolvedValue({})
  addEventListener.mockReset()
  removeEventListener.mockReset()
})

afterEach(() => {
  vi.unstubAllEnvs()
  Reflect.deleteProperty(navigator, "serviceWorker")
})

describe("PwaRegister", () => {
  it("非生产环境不注册 Service Worker（避免和 dev HMR 打架）", () => {
    vi.stubEnv("NODE_ENV", "test")
    stubServiceWorker()
    render(<PwaRegister />)
    expect(register).not.toHaveBeenCalled()
  })

  it("生产环境注册 /service-worker.js（根作用域）并监听更新", () => {
    vi.stubEnv("NODE_ENV", "production")
    stubServiceWorker()
    const { unmount } = render(<PwaRegister />)
    expect(register).toHaveBeenCalledWith("/service-worker.js", { scope: "/" })
    expect(addEventListener).toHaveBeenCalledWith("controllerchange", expect.any(Function))
    unmount()
    expect(removeEventListener).toHaveBeenCalledWith("controllerchange", expect.any(Function))
  })

  it("不支持 serviceWorker 的环境静默跳过", () => {
    vi.stubEnv("NODE_ENV", "production")
    expect(() => render(<PwaRegister />)).not.toThrow()
    expect(register).not.toHaveBeenCalled()
  })
})
