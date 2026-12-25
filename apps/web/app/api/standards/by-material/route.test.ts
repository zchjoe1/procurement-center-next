// @vitest-environment node
import { NextRequest } from "next/server"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { hashPassword, login, SESSION_COOKIE } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { PRIVATE_STEADY_CACHE } from "@/lib/http-cache"

import { GET } from "./route"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
const viewerName = `stdbymat_${suffix}`
const materialName = `测试镁砂${suffix}`
const stdId = 8100000 + Math.floor(Math.random() * 100000)

let viewerCookie = ""

function req(material?: string, cookie?: string) {
  const qs = material === undefined ? "" : `?material=${encodeURIComponent(material)}`
  return new NextRequest(`http://localhost/api/standards/by-material${qs}`, {
    headers: cookie ? { cookie } : {},
  })
}

beforeAll(async () => {
  await prisma.user.create({
    data: {
      username: viewerName,
      passwordHash: await hashPassword("std-pass-9"),
      name: viewerName,
      role: "viewer",
      status: "approved",
    },
  })
  const result = await login(viewerName, "std-pass-9")
  if (!result.ok) throw new Error(result.error)
  viewerCookie = `${SESSION_COOKIE}=${result.token}`

  await prisma.materialStandard.create({
    data: {
      id: stdId,
      standardNo: `Q/BM-${suffix}`,
      materialName,
      status: "active",
    },
  })
})

afterAll(async () => {
  await prisma.materialStandard.deleteMany({ where: { id: stdId } })
  await prisma.session.deleteMany({ where: { user: { username: viewerName } } })
  await prisma.user.deleteMany({ where: { username: viewerName } })
})

describe("/api/standards/by-material", () => {
  it("空参、精确命中与模糊命中均返回 PRIVATE_STEADY_CACHE", async () => {
    const emptyRes = await GET(req("", viewerCookie))
    expect(emptyRes.status).toBe(200)
    expect(emptyRes.headers.get("cache-control")).toBe(PRIVATE_STEADY_CACHE)
    await expect(emptyRes.json()).resolves.toEqual({ rows: [], exact: true })

    const exactRes = await GET(req(materialName, viewerCookie))
    expect(exactRes.status).toBe(200)
    expect(exactRes.headers.get("cache-control")).toBe(PRIVATE_STEADY_CACHE)
    const exactBody = (await exactRes.json()) as { exact: boolean; rows: { id: number }[] }
    expect(exactBody.exact).toBe(true)
    expect(exactBody.rows.some((r) => r.id === stdId)).toBe(true)

    const fuzzyRes = await GET(req(`${materialName}（80目）`, viewerCookie))
    expect(fuzzyRes.status).toBe(200)
    expect(fuzzyRes.headers.get("cache-control")).toBe(PRIVATE_STEADY_CACHE)
    const fuzzyBody = (await fuzzyRes.json()) as { exact: boolean; rows: { id: number }[] }
    expect(fuzzyBody.exact).toBe(false)
    expect(fuzzyBody.rows.some((r) => r.id === stdId)).toBe(true)
  })
})
