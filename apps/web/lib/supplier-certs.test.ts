import { describe, expect, it } from "vitest"

import { certNoOf, statusOf } from "./supplier-certs"

describe("certNoOf", () => {
  it("提取证书编号 / 证书注册号 / 统一社会信用代码，容忍无冒号与空格", () => {
    expect(certNoOf("证书编号 FM 70107；认证机构 BSI")).toBe("FM 70107")
    expect(certNoOf("证书编号0070024Q51828R4M；认证范围：钛铁的生产")).toBe(
      "0070024Q51828R4M"
    )
    expect(certNoOf("证书注册号：50825Q11271R0S；符合GB/T 19001-2016")).toBe(
      "50825Q11271R0S"
    )
    expect(certNoOf("副本；统一社会信用代码91310000631696382C；法定代表人")).toBe(
      "91310000631696382C"
    )
    expect(certNoOf("统一社会信用代码 91210700728414556H；有限责任公司")).toBe(
      "91210700728414556H"
    )
    expect(certNoOf("营业期限：2020年12月09日至长期")).toBeNull()
    expect(certNoOf("")).toBeNull()
    expect(certNoOf(null)).toBeNull()
  })
})

describe("statusOf", () => {
  it("按剩余天数分档：过期 / 30 天内含今天 / 正常有效 / 无到期日", () => {
    expect(statusOf(null)).toBe("noExpiry")
    expect(statusOf(-1)).toBe("expired")
    expect(statusOf(0)).toBe("due")
    expect(statusOf(30)).toBe("due")
    expect(statusOf(31)).toBe("valid")
  })
})
