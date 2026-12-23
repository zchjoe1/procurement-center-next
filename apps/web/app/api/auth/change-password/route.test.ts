import { NextRequest } from "next/server"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { getSessionUser, hashPassword, login, verifyPassword } from "@/lib/auth"
import { prisma } from "@/lib/db"

import { POST } from "./route"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
const username = `chpwd_${suffix}`
let userId = 0
let tokenA = ""
let tokenB = ""

function post(body: unknown, cookie?: string) {
  return new NextRequest("http://localhost/api/auth/change-password", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  })
}

beforeAll(async () => {
  // 本地库可能没追上 schema（audit_log 缺表，见 12-18 既有漂移）；CI 空库由 db push 建好。
  await prisma.$executeRawUnsafe(
    `CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      action TEXT NOT NULL,
      actor_id INTEGER NOT NULL,
      actor_name TEXT NOT NULL,
      at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      before TEXT NOT NULL DEFAULT '',
      after TEXT NOT NULL DEFAULT ''
    )`
  )
  const user = await prisma.user.create({
    data: {
      username,
      name: "改密测试",
      passwordHash: await hashPassword("old-pass-1"),
      role: "viewer",
      status: "approved",
    },
  })
  userId = user.id
  tokenA = `chpwd-a-${suffix}`
  tokenB = `chpwd-b-${suffix}`
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000)
  await prisma.session.createMany({
    data: [
      { token: tokenA, userId, expiresAt },
      { token: tokenB, userId, expiresAt },
    ],
  })
})

afterAll(async () => {
  await prisma.auditLog.deleteMany({ where: { entityId: String(userId) } })
  await prisma.session.deleteMany({ where: { userId } })
  await prisma.user.deleteMany({ where: { id: userId } })
})

describe("POST /api/auth/change-password", () => {
  it("未登录返回 401", async () => {
    const res = await POST(post({ currentPassword: "a", newPassword: "bbbbbb" }))
    expect(res.status).toBe(401)
  })

  it("当前密码不正确 / 新密码过短 / 新旧相同均拒绝且不改库", async () => {
    const bad = await POST(
      post({ currentPassword: "wrong", newPassword: "new-pass-1" }, `pc_sid=${tokenA}`)
    )
    expect(bad.status).toBe(400)
    expect((await bad.json()).error).toContain("当前密码")

    const short = await POST(
      post({ currentPassword: "old-pass-1", newPassword: "12345" }, `pc_sid=${tokenA}`)
    )
    expect(short.status).toBe(400)

    const same = await POST(
      post({ currentPassword: "old-pass-1", newPassword: "old-pass-1" }, `pc_sid=${tokenA}`)
    )
    expect(same.status).toBe(400)

    const user = await prisma.user.findUnique({ where: { id: userId } })
    expect(await verifyPassword("old-pass-1", user!.passwordHash)).toBe(true)
  })

  it("成功：新密码可登录、旧密码失效、其它会话作废当前保留、留审计", async () => {
    const res = await POST(
      post(
        { currentPassword: "old-pass-1", newPassword: "new-pass-2" },
        `pc_sid=${tokenA}`
      )
    )
    expect(res.status).toBe(200)
    expect((await res.json()).ok).toBe(true)

    const user = await prisma.user.findUnique({ where: { id: userId } })
    expect(await verifyPassword("new-pass-2", user!.passwordHash)).toBe(true)
    expect(await verifyPassword("old-pass-1", user!.passwordHash)).toBe(false)

    // 其他会话被作废，当前会话仍有效
    expect(await getSessionUser(tokenB)).toBeNull()
    expect(await getSessionUser(tokenA)).not.toBeNull()

    const again = await login(username, "old-pass-1")
    expect(again.ok).toBe(false)
    const fresh = await login(username, "new-pass-2")
    expect(fresh.ok).toBe(true)
    if (fresh.ok) {
      await prisma.session.deleteMany({ where: { token: fresh.token } })
    }

    const audit = await prisma.auditLog.findFirst({
      where: { entity: "user", entityId: String(userId), action: "password_changed" },
    })
    expect(audit).not.toBeNull()
    // 审计不记密码明文
    expect(audit!.after).not.toContain("new-pass-2")
    expect(audit!.before).not.toContain("old-pass-1")
  })
})
