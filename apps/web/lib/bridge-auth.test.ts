import { afterEach, describe, expect, it } from "vitest"

import { bridgeAuthHeaders } from "./bridge-auth"

const origToken = process.env.NC_BRIDGE_TOKEN

afterEach(() => {
  if (origToken === undefined) delete process.env.NC_BRIDGE_TOKEN
  else process.env.NC_BRIDGE_TOKEN = origToken
})

describe("bridgeAuthHeaders", () => {
  it("未配置 NC_BRIDGE_TOKEN 时不带 Authorization 头", () => {
    delete process.env.NC_BRIDGE_TOKEN
    expect(bridgeAuthHeaders()).toEqual({})
  })

  it("空白 token 视为未配置", () => {
    process.env.NC_BRIDGE_TOKEN = "   "
    expect(bridgeAuthHeaders()).toEqual({})
  })

  it("配置 token 时输出 Bearer 头并去掉首尾空白", () => {
    process.env.NC_BRIDGE_TOKEN = "  abc123  "
    expect(bridgeAuthHeaders()).toEqual({ Authorization: "Bearer abc123" })
  })
})
