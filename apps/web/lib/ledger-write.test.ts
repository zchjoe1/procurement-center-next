import { afterEach, describe, expect, it, vi } from "vitest"

import { ledgerWritesEnabled } from "./ledger-write"

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("台账写操作总开关", () => {
  it.each(["1", "true", "TRUE", "yes", "on"])(
    "ALLOW_LEDGER_WRITES=%s 视为开启",
    (value) => {
      vi.stubEnv("ALLOW_LEDGER_WRITES", value)
      expect(ledgerWritesEnabled()).toBe(true)
    }
  )

  it.each(["", "0", "false", "no", "off", "2"])(
    "ALLOW_LEDGER_WRITES=%s 视为关闭",
    (value) => {
      vi.stubEnv("ALLOW_LEDGER_WRITES", value)
      expect(ledgerWritesEnabled()).toBe(false)
    }
  )

  it("未设置时默认关闭", () => {
    vi.stubEnv("ALLOW_LEDGER_WRITES", "")
    delete process.env.ALLOW_LEDGER_WRITES
    expect(ledgerWritesEnabled()).toBe(false)
  })
})
