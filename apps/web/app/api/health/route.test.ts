import { afterEach, describe, expect, it, vi } from "vitest"

import { prisma } from "@/lib/db"
import pkg from "../../../package.json"

import { GET } from "./route"

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.resetModules()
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

  it("运行时 GIT_SHA 被旧值污染时仍返回构建时 SHA", async () => {
    vi.stubEnv("GIT_SHA", "80bd8fe")
    vi.stubEnv("PCN_BUILD_SHA", "989a51f")
    vi.resetModules()

    const { GET: FreshGET } = await import("./route")
    const res = await FreshGET()
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.version).toBe("989a51f")
    expect(body.version).not.toBe("80bd8fe")
    expect(Object.keys(body).sort()).toEqual(["db", "ok", "uptime", "version"])
  })

  it("没有构建时 SHA 时回退 package.json 版本号，不读取运行时 GIT_SHA", async () => {
    vi.stubEnv("GIT_SHA", "80bd8fe")
    vi.stubEnv("PCN_BUILD_SHA", "")
    vi.resetModules()

    const { GET: FreshGET } = await import("./route")
    const body = await (await FreshGET()).json()

    expect(body.version).toBe(pkg.version)
    expect(body.version).not.toBe("80bd8fe")
  })

  it("构建值为 unknown 时也回退 package.json 版本号", async () => {
    vi.stubEnv("PCN_BUILD_SHA", "unknown")
    vi.resetModules()

    const { GET: FreshGET } = await import("./route")
    const body = await (await FreshGET()).json()

    expect(body.version).toBe(pkg.version)
  })
})
