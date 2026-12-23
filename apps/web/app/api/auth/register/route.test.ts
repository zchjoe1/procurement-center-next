import { NextRequest } from "next/server"

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { hashPassword } from "@/lib/auth"
import { prisma } from "@/lib/db"

import { POST as login } from "../login/route"
import {
  GET as registerStatus,
  POST as register,
  resetRegisterRateLimit,
  validateRegistration,
} from "./route"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
const seedUsername = `signup_seed_${suffix}`
const created: string[] = [seedUsername]
const originalTrustProxy = process.env.AUTH_TRUST_PROXY

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  })
}

async function registerUser(username: string, password = "secret123") {
  const res = await register(post("/api/auth/register", { username, name: "测试用户", password }))
  created.push(username)
  return res
}

beforeAll(async () => {
  // 预置一个既有账号，确保本组非空库测试无论在空库还是真库上都走常规待审批分支。
  await prisma.user.create({
    data: {
      username: seedUsername,
      name: "种子管理员",
      passwordHash: await hashPassword("seed-pass-123"),
      role: "admin",
      status: "approved",
    },
  })
})

beforeEach(() => {
  resetRegisterRateLimit()
  delete process.env.AUTH_TRUST_PROXY
})

afterEach(() => {
  if (originalTrustProxy === undefined) delete process.env.AUTH_TRUST_PROXY
  else process.env.AUTH_TRUST_PROXY = originalTrustProxy
})

afterAll(async () => {
  await prisma.session.deleteMany({ where: { user: { username: { in: created } } } })
  await prisma.user.deleteMany({ where: { username: { in: created } } })
})

describe("注册参数校验", () => {
  it("用户名 trim 后不足 3 字符、姓名空、密码不足 8 位都给出中文提示", () => {
    expect(validateRegistration({ username: "  ab ", name: "张三", password: "123456" })).toEqual({
      ok: false,
      message: "用户名至少 3 个字符",
    })
    expect(validateRegistration({ username: "abc", name: "  ", password: "123456" })).toEqual({
      ok: false,
      message: "请输入姓名",
    })
    expect(validateRegistration({ username: "abc", name: "张三", password: "12345" })).toEqual({
      ok: false,
      message: "密码至少 8 位",
    })
  })

  it("超长用户名 / 姓名 / 密码被拦截", () => {
    expect(
      validateRegistration({ username: "a".repeat(65), name: "张三", password: "password123" })
    ).toEqual({ ok: false, message: "用户名不能超过 64 个字符" })
    expect(
      validateRegistration({ username: "alice", name: "张".repeat(65), password: "password123" })
    ).toEqual({ ok: false, message: "姓名不能超过 64 个字符" })
    expect(
      validateRegistration({ username: "alice", name: "张三", password: "p".repeat(129) })
    ).toEqual({ ok: false, message: "密码不能超过 128 位" })
  })

  it("合法参数 trim 后返回原样密码", () => {
    expect(
      validateRegistration({ username: "  alice ", name: " 李四 ", password: "12345678" })
    ).toEqual({ ok: true, username: "alice", name: "李四", password: "12345678" })
  })
})

describe("注册接口（非空库与限流）", () => {
  it("非空库 GET /api/auth/register 返回 bootstrap=false", async () => {
    const res = await registerStatus()
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({ ok: true, bootstrap: false })
  })

  it("成功建 pending 账号且不签会话", async () => {
    const username = `signup_ok_${suffix}`
    const res = await registerUser(username)

    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({
      ok: true,
      message: "注册成功，请等待管理员批准",
    })

    const user = await prisma.user.findUnique({ where: { username } })
    expect(user).toMatchObject({ role: "viewer", status: "pending", name: "测试用户" })
    expect(user?.passwordHash).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/)
    const sessions = await prisma.session.count({ where: { userId: user!.id } })
    expect(sessions).toBe(0)
  })

  it("重名返回 409", async () => {
    const username = `signup_dup_${suffix}`
    await registerUser(username)
    const res = await registerUser(username)

    expect(res.status).toBe(409)
    await expect(res.json()).resolves.toEqual({ ok: false, message: "用户名已存在" })
    expect(
      await prisma.user.count({ where: { username } })
    ).toBe(1)
  })

  it("非法参数返回 400", async () => {
    const res = await register(
      post("/api/auth/register", { username: "ab", name: "张三", password: "123" })
    )
    expect(res.status).toBe(400)
    await expect(res.json()).resolves.toMatchObject({
      ok: false,
      message: "用户名至少 3 个字符",
    })
  })

  it("pending 账号密码正确时登录被 403 拒绝", async () => {
    const username = `signup_pending_${suffix}`
    await registerUser(username, "pending123")

    const res = await login(
      post("/api/auth/login", { username, password: "pending123" })
    )
    expect(res.status).toBe(403)
    await expect(res.json()).resolves.toEqual({
      ok: false,
      error: "账号待管理员批准，请耐心等待",
      reason: "pending",
    })
    const user = await prisma.user.findUnique({ where: { username } })
    expect(await prisma.session.count({ where: { userId: user!.id } })).toBe(0)
  })

  it("密码错误时仍返回通用错误，不泄露待审批状态", async () => {
    const username = `signup_wrong_${suffix}`
    await registerUser(username, "right123")

    const res = await login(
      post("/api/auth/login", { username, password: "wrong123" })
    )
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({
      ok: false,
      error: "用户名或密码错误",
    })
  })

  it("可信反代下（AUTH_TRUST_PROXY=1）同一 IP 1 分钟内超过 5 次注册返回 429", async () => {
    process.env.AUTH_TRUST_PROXY = "1"
    for (let i = 0; i < 5; i++) {
      const res = await register(
        post(
          "/api/auth/register",
          { username: "ab", name: "限流测试", password: "123" },
          { "x-forwarded-for": "203.0.113.21" }
        )
      )
      expect(res.status).toBe(400)
    }
    const blocked = await register(
      post(
        "/api/auth/register",
        { username: "ab", name: "限流测试", password: "123" },
        { "x-forwarded-for": "203.0.113.21, 10.0.0.1" }
      )
    )
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get("retry-after")).toBe("60")

    // 换 IP 不受影响
    const otherIp = await register(
      post(
        "/api/auth/register",
        { username: "ab", name: "限流测试", password: "123" },
        { "x-forwarded-for": "203.0.113.22" }
      )
    )
    expect(otherIp.status).toBe(400)
  })

  it("默认不信任转发头：伪造 X-Forwarded-For 绕不过注册限流", async () => {
    const ips = ["1.1.1.1", "2.2.2.2", "3.3.3.3", "4.4.4.4", "5.5.5.5"]
    for (const ip of ips) {
      const res = await register(
        post(
          "/api/auth/register",
          { username: "ab", name: "伪造测试", password: "123" },
          { "x-forwarded-for": ip }
        )
      )
      expect(res.status).toBe(400)
    }
    const blocked = await register(
      post(
        "/api/auth/register",
        { username: "ab", name: "伪造测试", password: "123" },
        { "x-forwarded-for": "6.6.6.6" }
      )
    )
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get("retry-after")).toBe("60")
  })
})
