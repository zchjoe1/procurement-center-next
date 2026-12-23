import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { prisma } from "@/lib/db"
import { getCachedSession, setCachedSession } from "@/lib/proxy-session-cache"

import {
  SESSION_COOKIE,
  checkSession,
  getSessionRole,
  getSessionUser,
  hashPassword,
  login,
  logout,
  tokenFromCookie,
  verifyPassword,
} from "./auth"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
const USERNAME = `auth_${suffix}`
const PASSWORD = "auth-pass-123"
const createdUsers: number[] = []

async function makeUser(tag: string, status: string, name = "") {
  const user = await prisma.user.create({
    data: {
      username: `${USERNAME}_${tag}`,
      passwordHash: await hashPassword(PASSWORD),
      name,
      role: "viewer",
      status,
    },
  })
  createdUsers.push(user.id)
  return user
}

beforeAll(async () => {
  await makeUser("ok", "approved", "测试用户")
})

afterAll(async () => {
  await prisma.session.deleteMany({ where: { userId: { in: createdUsers } } })
  await prisma.user.deleteMany({ where: { id: { in: createdUsers } } })
})

describe("hashPassword / verifyPassword", () => {
  it("产出 salt:hash 格式，同一口令两次 hash 不同", async () => {
    const a = await hashPassword("same-pass")
    const b = await hashPassword("same-pass")
    expect(a).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/)
    expect(a).not.toBe(b)
    expect(await verifyPassword("same-pass", a)).toBe(true)
    expect(await verifyPassword("same-pass", b)).toBe(true)
  })

  it("口令错误返回 false", async () => {
    expect(await verifyPassword("wrong-pass", await hashPassword("same-pass"))).toBe(false)
  })

  it("格式异常或 hash 长度不对返回 false，不抛错", async () => {
    expect(await verifyPassword("x", "")).toBe(false)
    expect(await verifyPassword("x", "no-colon")).toBe(false)
    expect(await verifyPassword("x", "salt:short")).toBe(false)
  })
})

describe("login", () => {
  it("账号密码正确：发 token、写会话、更新 lastLoginAt", async () => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { username: `${USERNAME}_ok` },
    })
    const before = user.lastLoginAt
    const result = await login(user.username, PASSWORD)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.token).toMatch(/^[0-9a-f]{48}$/)
    expect(result.expiresAt.getTime()).toBeGreaterThan(Date.now() + 6 * 24 * 3600 * 1000)
    expect(result.name).toBe("测试用户")

    const session = await prisma.session.findUnique({ where: { token: result.token } })
    expect(session?.userId).toBe(user.id)
    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } })
    expect(updated.lastLoginAt?.getTime() ?? 0).toBeGreaterThan(before?.getTime() ?? 0)

    await prisma.session.deleteMany({ where: { token: result.token } })
  })

  it("没填姓名时回退用户名", async () => {
    const user = await makeUser("noname", "approved")
    const result = await login(user.username, PASSWORD)
    expect(result.ok && result.name).toBe(user.username)
    if (result.ok) await prisma.session.deleteMany({ where: { token: result.token } })
  })

  it("密码错误与账号不存在返回同一句错误，不泄露账号状态", async () => {
    const wrong = await login(`${USERNAME}_ok`, "bad-password")
    const missing = await login(`${USERNAME}_no_such_user`, PASSWORD)
    expect(wrong).toEqual({ ok: false, error: "用户名或密码错误" })
    expect(missing).toEqual({ ok: false, error: "用户名或密码错误" })
  })

  it("密码正确但待审批返回 pending", async () => {
    const user = await makeUser("pending", "pending")
    const result = await login(user.username, PASSWORD)
    expect(result).toEqual({
      ok: false,
      error: "账号待管理员批准，请耐心等待",
      reason: "pending",
    })
  })

  it("密码正确但被禁用返回 disabled", async () => {
    const user = await makeUser("disabled", "disabled")
    const result = await login(user.username, PASSWORD)
    expect(result).toEqual({
      ok: false,
      error: "账号已被禁用，请联系管理员",
      reason: "disabled",
    })
  })

  it("待审批/禁用账号密码错误时不暴露状态", async () => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { username: `${USERNAME}_disabled` },
    })
    const result = await login(user.username, "bad-password")
    expect(result).toEqual({ ok: false, error: "用户名或密码错误" })
  })
})

describe("logout / getSessionUser / checkSession / getSessionRole", () => {
  it("logout 只删指定 token，未传 token 不抛错", async () => {
    const user = await makeUser("session", "approved")
    const first = await login(user.username, PASSWORD)
    const second = await login(user.username, PASSWORD)
    expect(first.ok && second.ok).toBe(true)
    if (!first.ok || !second.ok) return

    setCachedSession(`${SESSION_COOKIE}=${first.token}`, {
      userId: user.id,
      role: "viewer",
      username: user.username,
    })
    setCachedSession(`${SESSION_COOKIE}=${second.token}`, {
      userId: user.id,
      role: "viewer",
      username: user.username,
    })

    await logout(first.token)
    expect(await prisma.session.findUnique({ where: { token: first.token } })).toBeNull()
    expect(await prisma.session.findUnique({ where: { token: second.token } })).not.toBeNull()
    expect(getCachedSession(`${SESSION_COOKIE}=${first.token}`)).toBeUndefined()
    expect(getCachedSession(`${SESSION_COOKIE}=${second.token}`)).toBeDefined()

    await logout(undefined)
    await logout("not-a-token")
    await prisma.session.deleteMany({ where: { userId: user.id } })
  })

  it("有效会话带出用户字段与角色", async () => {
    const user = await makeUser("ok2", "approved", "带出用户")
    const result = await login(user.username, PASSWORD)
    if (!result.ok) throw new Error("login failed")

    const sessionUser = await getSessionUser(result.token)
    expect(sessionUser).toEqual({
      id: user.id,
      username: user.username,
      name: "带出用户",
      role: "viewer",
      status: "approved",
      ncPerson: "",
      email: "",
    })
    await expect(checkSession(result.token)).resolves.toBe(true)
    await expect(getSessionRole(result.token)).resolves.toBe("viewer")
    await prisma.session.deleteMany({ where: { token: result.token } })
  })

  it("无 token / 不存在 token 返回 null", async () => {
    await expect(getSessionUser(undefined)).resolves.toBeNull()
    await expect(getSessionUser("missing-token")).resolves.toBeNull()
    await expect(checkSession(undefined)).resolves.toBe(false)
    await expect(getSessionRole(undefined)).resolves.toBeNull()
  })

  it("过期会话返回 null 并顺手删掉", async () => {
    const user = await makeUser("expired", "approved")
    const token = `expired-${suffix}`
    await prisma.session.create({
      data: { token, userId: user.id, expiresAt: new Date(Date.now() - 1000) },
    })
    await expect(getSessionUser(token)).resolves.toBeNull()
    expect(await prisma.session.findUnique({ where: { token } })).toBeNull()
  })

  it("非 approved 账号即使库内仍有会话也返回 null", async () => {
    const user = await makeUser("sess_dis", "disabled")
    const token = `disabled-sess-${suffix}`
    await prisma.session.create({
      data: { token, userId: user.id, expiresAt: new Date(Date.now() + 60_000) },
    })
    await expect(getSessionUser(token)).resolves.toBeNull()
    await prisma.session.deleteMany({ where: { token } })
  })
})

describe("tokenFromCookie", () => {
  it("从多个 cookie 中取出会话 token", () => {
    expect(tokenFromCookie(`theme=dark; ${SESSION_COOKIE}=abc123; other=1`)).toBe("abc123")
  })

  it("没有该 cookie 或整头为空返回 undefined", () => {
    expect(tokenFromCookie("theme=dark")).toBeUndefined()
    expect(tokenFromCookie(null)).toBeUndefined()
    expect(tokenFromCookie("")).toBeUndefined()
  })
})
