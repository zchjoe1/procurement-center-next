import { afterEach, describe, expect, it, vi } from "vitest"

import { prisma } from "@/lib/db"

import { GET } from "./route"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("GET /api/health", () => {
  it("数据库可用时返回 200 与 ok:true", async () => {
    const res = await GET()
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.db).toBe(true)
    expect(typeof body.uptime).toBe("number")
    expect(String(body.version)).not.toBe("")
  })

  it("数据库探活失败时返回 503 与 ok:false，且不泄漏错误原文", async () => {
    vi.spyOn(prisma, "$queryRaw").mockRejectedValueOnce(
      new Error("secret-host:5432 refused")
    )

    const res = await GET()
    const body = await res.json()

    expect(res.status).toBe(503)
    expect(body.ok).toBe(false)
    expect(body.db).toBe(false)
    expect(JSON.stringify(body)).not.toContain("secret-host")
  })
})
