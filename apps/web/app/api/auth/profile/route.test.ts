import { NextRequest } from "next/server"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { hashPassword } from "@/lib/auth"
import { prisma } from "@/lib/db"

import { GET, PATCH } from "./route"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
const username = `profile_${suffix}`
// 测试工号必须唯一，不能撞上测试库里真实账号已绑的工号。
const ncPerson = `T${suffix.replace(/[^a-zA-Z0-9]/g, "")}`.slice(0, 12)
let userId = 0
let otherUserId = 0
const otherName = `占用者${suffix}`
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
      passwordHash: await hashPassword("pass-12345"),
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
  await prisma.user.deleteMany({ where: { id: { in: [userId, otherUserId] } } })
})

describe("/api/auth/profile", () => {
  it("未登录 GET/PATCH 返回 401", async () => {
    expect((await GET(req("GET", undefined, false))).status).toBe(401)
    expect((await PATCH(req("PATCH", { email: "a@b.co" }, false))).status).toBe(401)
  })

  it("PATCH 绑定工号与邮箱，GET 能读回", async () => {
    const res = await PATCH(req("PATCH", { ncPerson: ` ${ncPerson} `, email: " a@test.local " }))
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({
      ok: true,
      user: { ncPerson, email: "a@test.local" },
    })

    const got = await GET(req("GET"))
    const body = (await got.json()) as { user: { ncPerson: string; email: string } }
    expect(body.user.ncPerson).toBe(ncPerson)
    expect(body.user.email).toBe("a@test.local")

    // 重复保存自己的工号不算冲突
    expect((await PATCH(req("PATCH", { ncPerson }))).status).toBe(200)
  })

  it("工号已被其他账号占用返回 409，原绑定不变", async () => {
    const takenCode = `O${suffix.replace(/[^a-zA-Z0-9]/g, "")}`.slice(0, 12)
    const other = await prisma.user.create({
      data: {
        username: `other_${suffix}`,
        name: otherName,
        passwordHash: await hashPassword("pass-12345"),
        role: "viewer",
        status: "approved",
        ncPerson: takenCode,
      },
    })
    otherUserId = other.id

    const res = await PATCH(req("PATCH", { ncPerson: takenCode }))
    expect(res.status).toBe(409)
    const body = (await res.json()) as { ok: boolean; error: string }
    expect(body.ok).toBe(false)
    expect(body.error).toContain("已被")
    expect(body.error).toContain(otherName)

    const me = await prisma.user.findUnique({ where: { id: userId } })
    expect(me?.ncPerson).toBe(ncPerson)
  })

  it("非法工号 / 邮箱返回 400，空对象返回 400", async () => {
    expect((await PATCH(req("PATCH", { ncPerson: "有中文" }))).status).toBe(400)
    expect((await PATCH(req("PATCH", { email: "not-mail" }))).status).toBe(400)
    expect((await PATCH(req("PATCH", {}))).status).toBe(400)
  })
})
