import { NextRequest } from "next/server"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { hashPassword } from "@/lib/auth"
import { prisma } from "@/lib/db"

import { GET, PATCH } from "./route"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
const username = `profile_${suffix}`
let userId = 0
const token = `profile-${suffix}`
const cookie = `pc_sid=${token}`

function req(method: string, body?: unknown, withCookie = true) {
  return new NextRequest("http://localhost/api/auth/profile", {
    method,
    headers: {
      "content-type": "application/json",
      ...(withCookie ? { cookie } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
}

beforeAll(async () => {
  const user = await prisma.user.create({
    data: {
      username,
      name: "资料测试",
      passwordHash: hashPassword("pass-12345"),
      role: "viewer",
      status: "approved",
    },
  })
  userId = user.id
  await prisma.session.create({
    data: { token, userId, expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
  })
})

afterAll(async () => {
  await prisma.session.deleteMany({ where: { userId } })
  await prisma.user.deleteMany({ where: { id: userId } })
})

describe("/api/auth/profile", () => {
  it("未登录 GET/PATCH 返回 401", async () => {
    expect((await GET(req("GET", undefined, false))).status).toBe(401)
    expect((await PATCH(req("PATCH", { email: "a@b.co" }, false))).status).toBe(401)
  })

  it("PATCH 绑定工号与邮箱，GET 能读回", async () => {
    const res = await PATCH(req("PATCH", { ncPerson: " 000271 ", email: " a@test.local " }))
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({
      ok: true,
      user: { ncPerson: "000271", email: "a@test.local" },
    })

    const got = await GET(req("GET"))
    const body = (await got.json()) as { user: { ncPerson: string; email: string } }
    expect(body.user.ncPerson).toBe("000271")
    expect(body.user.email).toBe("a@test.local")
  })

  it("非法工号 / 邮箱返回 400，空对象返回 400", async () => {
    expect((await PATCH(req("PATCH", { ncPerson: "有中文" }))).status).toBe(400)
    expect((await PATCH(req("PATCH", { email: "not-mail" }))).status).toBe(400)
    expect((await PATCH(req("PATCH", {}))).status).toBe(400)
  })
})
