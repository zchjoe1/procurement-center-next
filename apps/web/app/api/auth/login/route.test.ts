import { NextRequest } from "next/server"

import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest"

import { hashPassword } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { resetLoginThrottle } from "@/lib/login-throttle"

import { POST } from "./route"

const username = `throttle_${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
const password = "correct-pass-9"

function request(body: unknown, ip = "10.9.8.7") {
  return new NextRequest("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  resetLoginThrottle()
  delete process.env.AUTH_TRUST_PROXY
})

afterEach(() => {
  delete process.env.AUTH_TRUST_PROXY
})

afterAll(async () => {
  await prisma.session.deleteMany({ where: { user: { username } } })
  await prisma.user.deleteMany({ where: { username } })
})

describe("登录失败限速", () => {
  it("连错 5 次后第 6 次（即使密码正确）返回 429", async () => {
    await prisma.user.create({
      data: {
        username,
        passwordHash: await hashPassword(password),
        name: username,
        role: "viewer",
        status: "approved",
      },
    })

    const wrong = { username, password: "wrong-pass-000" }
    for (let i = 0; i < 5; i++) {
      const res = await POST(request(wrong))
      expect(res.status).toBe(200)
      expect((await res.json()).ok).toBe(false)
    }

    const locked = await POST(request({ username, password }))
    expect(locked.status).toBe(429)
    expect(locked.headers.get("Retry-After")).toBeTruthy()
    const body = await locked.json()
    expect(body.ok).toBe(false)
    // 不泄露账号是否存在 / 是否只是密码错
    expect(body.error).toContain("尝试次数过多")
  })

  it("可信反代下按 (用户名, IP) 隔离：换 IP 仍可登录", async () => {
    process.env.AUTH_TRUST_PROXY = "1"
    for (let i = 0; i < 5; i++) await POST(request({ username, password: "bad-pass-000" }, "10.9.8.7"))
    expect((await POST(request({ username, password }, "10.9.8.7"))).status).toBe(429)
    expect((await POST(request({ username, password }, "10.9.8.8"))).status).toBe(200)
  })

  it("默认不信任转发头：伪造 X-Forwarded-For 绕不过锁定", async () => {
    const spoof = ["1.1.1.1", "2.2.2.2", "3.3.3.3", "4.4.4.4", "5.5.5.5"]
    for (let i = 0; i < 5; i++) {
      await POST(request({ username, password: "bad-pass-000" }, spoof[i]))
    }
    // 第 6 次换一个新 IP 头也照样被锁（key 用 direct，不看头）
    expect((await POST(request({ username, password }, "6.6.6.6"))).status).toBe(429)
  })

  it("成功登录后计数清零，不会攒到下次误锁", async () => {
    resetLoginThrottle()
    for (let i = 0; i < 4; i++) await POST(request({ username, password: "bad-pass-000" }))
    expect((await POST(request({ username, password }))).status).toBe(200)
    // 清零后再错 4 次也不会触发锁定
    for (let i = 0; i < 4; i++) {
      await POST(request({ username, password: "bad-pass-000" }))
    }
    expect((await POST(request({ username, password }))).status).toBe(200)
  })
})
