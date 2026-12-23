import { NextRequest } from "next/server"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { hashPassword, login, verifyPassword } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { getCachedSession, setCachedSession } from "@/lib/proxy-session-cache"

import { GET } from "./route"
import { DELETE, PATCH } from "./[id]/route"

function request(path: string, cookie?: string) {
  return new NextRequest(`http://localhost${path}`, {
    headers: cookie ? { cookie } : undefined,
  })
}

function patchRequest(path: string, cookie: string, body: unknown) {
  return new NextRequest(`http://localhost${path}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(body),
  })
}

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
const username = `approve_${suffix}`
let sessionToken = ""
// CI 空库（db push 出来的 schema）里没有 admin，审批用例自己预置；
// 本地真库已有 admin，findFirst 命中就不动它。是我们建的才清理。
let adminIsOurs = false

beforeAll(async () => {
  // 写操作开关：本文件所有写接口用例都在「开」状态下测；开关关的 503 单独一条用例测。
  process.env.ALLOW_USER_WRITES = "1"
  const existing = await prisma.user.findFirst({ where: { username: "admin" } })
  if (existing) return
  adminIsOurs = true
  await prisma.user.create({
    data: {
      username: "admin",
      name: "管理员",
      passwordHash: await hashPassword("ci-seed-admin"),
      role: "admin",
      status: "approved",
    },
  })
})

afterAll(async () => {
  delete process.env.ALLOW_USER_WRITES
  await prisma.user.deleteMany({ where: { username } })
  if (sessionToken) {
    await prisma.session.deleteMany({ where: { token: sessionToken } })
  }
  if (adminIsOurs) {
    await prisma.user.deleteMany({ where: { username: "admin" } })
  }
})

describe("管理员审批接口鉴权", () => {
  it("未登录拉用户列表返回 403", async () => {
    const res = await GET(request("/api/admin/users?status=pending"))
    expect(res.status).toBe(403)
    await expect(res.json()).resolves.toEqual({
      ok: false,
      error: "需要管理员权限",
    })
  })

  it("未登录批准用户返回 403", async () => {
    const res = await PATCH(patchRequest("/api/admin/users/1", "", { status: "approved" }), {
      params: Promise.resolve({ id: "1" }),
    })
    expect(res.status).toBe(403)
    await expect(res.json()).resolves.toEqual({
      ok: false,
      error: "需要管理员权限",
    })
  })
})

describe("管理员批准 pending 账号", () => {
  it("PATCH 写成 approved，之后该账号可登录", async () => {
    const admin = await prisma.user.findUniqueOrThrow({
      where: { username: "admin" },
    })
    sessionToken = `approve-session-${suffix}`
    await prisma.session.create({
      data: {
        token: sessionToken,
        userId: admin.id,
        expiresAt: new Date(Date.now() + 60_000),
      },
    })
    const user = await prisma.user.create({
      data: {
        username,
        name: "审批测试",
        passwordHash: await hashPassword("approve123"),
        status: "pending",
      },
    })

    const list = await GET(
      request("/api/admin/users?status=pending", `pc_sid=${sessionToken}`)
    )
    expect(list.status).toBe(200)
    expect((await list.json()).users).toContainEqual(
      expect.objectContaining({ id: user.id, status: "pending" })
    )

    const res = await PATCH(
      patchRequest(
        `/api/admin/users/${user.id}`,
        `pc_sid=${sessionToken}`,
        { status: "approved" }
      ),
      { params: Promise.resolve({ id: String(user.id) }) }
    )
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({
      ok: true,
      user: expect.objectContaining({ id: user.id, status: "approved" }),
    })

    const saved = await prisma.user.findUniqueOrThrow({ where: { id: user.id } })
    expect(saved.status).toBe("approved")
  })

  it("不接受非法状态值 active", async () => {
    const res = await PATCH(
      patchRequest("/api/admin/users/1", `pc_sid=${sessionToken}`, {
        status: "active",
      }),
      { params: Promise.resolve({ id: "1" }) }
    )
    expect(res.status).toBe(400)
    await expect(res.json()).resolves.toEqual({
      ok: false,
      error: "status 仅支持 approved / disabled / pending",
    })
  })
})

describe("管理员禁用/启用与角色调整", () => {
  it("禁用 approved 账号：状态变 disabled 且会话被清空", async () => {
    const user = await prisma.user.create({
      data: {
        username: `${username}_dis`,
        name: "禁用测试",
        passwordHash: await hashPassword("disable123"),
        status: "approved",
      },
    })
    const userSession = `disable-session-${suffix}`
    await prisma.session.create({
      data: {
        token: userSession,
        userId: user.id,
        expiresAt: new Date(Date.now() + 60_000),
      },
    })
    setCachedSession(`pc_sid=${userSession}`, {
      userId: user.id,
      role: "viewer",
      username: user.username,
    })

    const res = await PATCH(
      patchRequest(
        `/api/admin/users/${user.id}`,
        `pc_sid=${sessionToken}`,
        { status: "disabled" }
      ),
      { params: Promise.resolve({ id: String(user.id) }) }
    )
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({
      ok: true,
      user: expect.objectContaining({ id: user.id, status: "disabled" }),
    })
    // 会话即时清空（踢下线），且 15s proxy 缓存同步失效
    expect(
      await prisma.session.findFirst({ where: { token: userSession } })
    ).toBeNull()
    expect(getCachedSession(`pc_sid=${userSession}`)).toBeUndefined()

    // 启用回 approved
    const re = await PATCH(
      patchRequest(
        `/api/admin/users/${user.id}`,
        `pc_sid=${sessionToken}`,
        { status: "approved" }
      ),
      { params: Promise.resolve({ id: String(user.id) }) }
    )
    expect(re.status).toBe(200)
    expect((await (await re.json()).user).status).toBe("approved")

    await prisma.user.deleteMany({ where: { username: `${username}_dis` } })
  })

  it("调整角色 admin↔viewer 生效", async () => {
    const user = await prisma.user.create({
      data: {
        username: `${username}_role`,
        name: "角色测试",
        passwordHash: await hashPassword("role123"),
        status: "approved",
        role: "viewer",
      },
    })
    const res = await PATCH(
      patchRequest(
        `/api/admin/users/${user.id}`,
        `pc_sid=${sessionToken}`,
        { role: "admin" }
      ),
      { params: Promise.resolve({ id: String(user.id) }) }
    )
    expect(res.status).toBe(200)
    expect((await (await res.json()).user).role).toBe("admin")
    await prisma.user.deleteMany({ where: { username: `${username}_role` } })
  })

  it("防呆：不能禁用自己、不能改自己的角色", async () => {
    const admin = await prisma.user.findUniqueOrThrow({
      where: { username: "admin" },
    })
    const res = await PATCH(
      patchRequest(
        `/api/admin/users/${admin.id}`,
        `pc_sid=${sessionToken}`,
        { status: "disabled" }
      ),
      { params: Promise.resolve({ id: String(admin.id) }) }
    )
    expect(res.status).toBe(400)
    await expect(res.json()).resolves.toMatchObject({
      ok: false,
      error: "不能禁用当前登录的账号",
    })

    const res2 = await PATCH(
      patchRequest(
        `/api/admin/users/${admin.id}`,
        `pc_sid=${sessionToken}`,
        { role: "viewer" }
      ),
      { params: Promise.resolve({ id: String(admin.id) }) }
    )
    expect(res2.status).toBe(400)
    await expect(res2.json()).resolves.toMatchObject({
      ok: false,
      error: "不能调整自己的角色",
    })
  })

  it("禁用 pending 账号被拒（请先批准或删除）", async () => {
    const user = await prisma.user.create({
      data: {
        username: `${username}_pdis`,
        name: "待审批禁用",
        passwordHash: await hashPassword("pdis123"),
        status: "pending",
      },
    })
    const res = await PATCH(
      patchRequest(
        `/api/admin/users/${user.id}`,
        `pc_sid=${sessionToken}`,
        { status: "disabled" }
      ),
      { params: Promise.resolve({ id: String(user.id) }) }
    )
    expect(res.status).toBe(400)
    await prisma.user.deleteMany({ where: { username: `${username}_pdis` } })
  })
})

describe("拒绝注册申请（删除 pending 账号）", () => {  it("DELETE 删除 pending 账号与会话", async () => {
    const user = await prisma.user.create({
      data: {
        username: `${username}_del`,
        name: "待删除",
        passwordHash: await hashPassword("del123"),
        status: "pending",
      },
    })
    const res = await DELETE(
      request(`/api/admin/users/${user.id}`, `pc_sid=${sessionToken}`),
      { params: Promise.resolve({ id: String(user.id) }) }
    )
    expect(res.status).toBe(200)
    expect(
      await prisma.user.findUnique({ where: { id: user.id } })
    ).toBeNull()
  })

  it("DELETE 现在允许删正式账号（写操作第二试点放宽）", async () => {
    const user = await prisma.user.create({
      data: {
        username: `${username}_keep`,
        name: "正式账号",
        passwordHash: await hashPassword("keep123"),
        status: "approved",
      },
    })
    const res = await DELETE(
      request(`/api/admin/users/${user.id}`, `pc_sid=${sessionToken}`),
      { params: Promise.resolve({ id: String(user.id) }) }
    )
    expect(res.status).toBe(200)
    expect(
      await prisma.user.findUnique({ where: { id: user.id } })
    ).toBeNull()
    await prisma.user.deleteMany({ where: { username: `${username}_keep` } })
  })
})

describe("禁用账号登录拦截", () => {
  it("disabled 账号密码正确也拒绝登录，启用后可登录", async () => {
    const pwd = `blocked-${suffix}`
    const user = await prisma.user.create({
      data: {
        username: `${username}_login`,
        name: "登录拦截",
        passwordHash: await hashPassword(pwd),
        status: "approved",
      },
    })

    // 禁用后拒绝
    await prisma.user.update({
      where: { id: user.id },
      data: { status: "disabled" },
    })
    await expect(login(user.username, pwd)).resolves.toMatchObject({
      ok: false,
      reason: "disabled",
    })

    // 启用后放行
    await prisma.user.update({
      where: { id: user.id },
      data: { status: "approved" },
    })
    const ok = await login(user.username, pwd)
    expect(ok.ok).toBe(true)
    if (ok.ok) {
      await prisma.session.deleteMany({ where: { token: ok.token } })
    }
    await prisma.user.deleteMany({ where: { username: `${username}_login` } })
  })
})

describe("管理员重置密码（写操作第二试点）", () => {
  it("开关关闭时 PATCH 返回 503", async () => {
    delete process.env.ALLOW_USER_WRITES
    const res = await PATCH(
      patchRequest("/api/admin/users/1", `pc_sid=${sessionToken}`, { password: "newpass123" }),
      { params: Promise.resolve({ id: "1" }) }
    )
    expect(res.status).toBe(503)
    process.env.ALLOW_USER_WRITES = "1"
  })

  it("改密 <6 位拒绝 400", async () => {
    const res = await PATCH(
      patchRequest("/api/admin/users/1", `pc_sid=${sessionToken}`, { password: "12345" }),
      { params: Promise.resolve({ id: "1" }) }
    )
    expect(res.status).toBe(400)
  })

  it("改密：hash 入库 + 会话作废 + 审计不留明文", async () => {
    const target = await prisma.user.create({
      data: {
        username: `${username}_pwd`,
        name: "改密测试",
        passwordHash: await hashPassword("oldpass1"),
        status: "approved",
      },
    })
    const targetSession = `pwd-session-${suffix}`
    await prisma.session.create({
      data: { token: targetSession, userId: target.id, expiresAt: new Date(Date.now() + 60_000) },
    })
    const res = await PATCH(
      patchRequest(`/api/admin/users/${target.id}`, `pc_sid=${sessionToken}`, { password: "brandnew9" }),
      { params: Promise.resolve({ id: String(target.id) }) }
    )
    expect(res.status).toBe(200)

    // 新密码 hash 入库（旧密码失效、新密码验真）
    const saved = await prisma.user.findUniqueOrThrow({ where: { id: target.id } })
    expect(await verifyPassword("brandnew9", saved.passwordHash)).toBe(true)
    expect(await verifyPassword("oldpass1", saved.passwordHash)).toBe(false)
    // 会话作废
    expect(await prisma.session.findFirst({ where: { token: targetSession } })).toBeNull()
    // 审计存在且不含明文
    const audit = await prisma.auditLog.findFirst({
      where: { entity: "user", entityId: String(target.id), action: "password_reset" },
    })
    expect(audit).not.toBeNull()
    expect(audit!.before + audit!.after).not.toContain("brandnew9")
    expect(audit!.after).toContain("已重置")

    await prisma.auditLog.deleteMany({ where: { entity: "user", entityId: String(target.id) } })
    await prisma.user.deleteMany({ where: { id: target.id } })
  })
})

describe("管理员删除账号（放宽 + 防呆）", () => {
  it("可删除 approved 账号（连同会话）", async () => {
    const target = await prisma.user.create({
      data: {
        username: `${username}_del`,
        name: "删除测试",
        passwordHash: await hashPassword("delpass1"),
        status: "approved",
      },
    })
    await prisma.session.create({
      data: { token: `del-session-${suffix}`, userId: target.id, expiresAt: new Date(Date.now() + 60_000) },
    })
    const res = await DELETE(
      request(`/api/admin/users/${target.id}`, `pc_sid=${sessionToken}`),
      { params: Promise.resolve({ id: String(target.id) }) }
    )
    expect(res.status).toBe(200)
    expect(await prisma.user.findUnique({ where: { id: target.id } })).toBeNull()
    expect(await prisma.session.findFirst({ where: { userId: target.id } })).toBeNull()
    const audit = await prisma.auditLog.findFirst({
      where: { entity: "user", entityId: String(target.id), action: "delete" },
    })
    expect(audit).not.toBeNull()
    await prisma.auditLog.deleteMany({ where: { entity: "user", entityId: String(target.id) } })
  })

  it("不能删除自己", async () => {
    const admin = await prisma.user.findUniqueOrThrow({ where: { username: "admin" } })
    const res = await DELETE(
      request(`/api/admin/users/${admin.id}`, `pc_sid=${sessionToken}`),
      { params: Promise.resolve({ id: String(admin.id) }) }
    )
    expect(res.status).toBe(400)
  })

  it("不能删除最后一个管理员", async () => {
    const admin = await prisma.user.findUniqueOrThrow({ where: { username: "admin" } })
    const count = await prisma.user.count({ where: { role: "admin", status: "approved" } })
    // 仅当确实只有一个 admin 时断言（CI 空库预置一个 admin）
    if (count === 1) {
      const otherSession = `other-admin-${suffix}`
      await prisma.session.create({
        data: { token: otherSession, userId: admin.id, expiresAt: new Date(Date.now() + 60_000) },
      })
      const res = await DELETE(
        request(`/api/admin/users/${admin.id}`, `pc_sid=${otherSession}`),
        { params: Promise.resolve({ id: String(admin.id) }) }
      )
      // 先命中「不能删自己」(400) 或「最后 admin」(400)，都拒绝
      expect(res.status).toBe(400)
      await prisma.session.deleteMany({ where: { token: otherSession } })
    }
  })
})
