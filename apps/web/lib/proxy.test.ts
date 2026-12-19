import { NextRequest } from "next/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { proxy } from "../proxy"

function mockMe(role: string | null) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      json: async () => (role ? { ok: true, role } : { ok: false }),
    }))
  )
}

afterEach(() => vi.unstubAllGlobals())

function request(path: string) {
  return new NextRequest(new URL(path, "http://localhost:3000"))
}

describe("proxy role gate", () => {
  it("redirects a viewer away from the admin page", async () => {
    mockMe("viewer")
    const res = await proxy(request("/admin/users"))
    expect(res.status).toBe(307)
    expect(new URL(res.headers.get("location")!).searchParams.get("denied")).toBe(
      "admin"
    )
  })

  it("lets an admin through to the admin page", async () => {
    mockMe("admin")
    const res = await proxy(request("/admin/users"))
    expect(res.headers.get("location")).toBeNull()
  })

  it("redirects an anonymous visitor to sign-in", async () => {
    mockMe(null)
    const res = await proxy(request("/admin/users"))
    expect(new URL(res.headers.get("location")!).pathname).toBe("/sign-in")
  })

  it("does not gate normal pages by role", async () => {
    mockMe("viewer")
    const res = await proxy(request("/ledger/standards"))
    expect(res.headers.get("location")).toBeNull()
  })
})
