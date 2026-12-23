import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

type FakeUser = {
  id: number
  username: string
  name: string
  passwordHash: string
  role: string
  status: string
}

type FakeAudit = {
  entity: string
  entityId: string
  action: string
  actorId: number
  actorName: string
  before: string
  after: string
}

const mem = vi.hoisted(() => ({
  nextId: 1,
  users: [] as FakeUser[],
  audits: [] as FakeAudit[],
}))

vi.mock("@/lib/user-columns", () => ({
  ensureUserColumns: vi.fn(async () => undefined),
}))

vi.mock("@/lib/db", () => {
  const userApi = {
    count: async () => mem.users.length,
    findUnique: async ({ where }: { where: { username: string } }) =>
      mem.users.find((u) => u.username === where.username) ?? null,
    findFirst: async () =>
      [...mem.users].sort((a, b) => a.id - b.id)[0] ?? null,
    create: async ({ data }: { data: Omit<FakeUser, "id"> }) => {
      const row: FakeUser = { id: mem.nextId++, ...data }
      mem.users.push(row)
      return row
    },
    update: async ({
      where,
      data,
    }: {
      where: { id: number }
      data: Partial<FakeUser>
    }) => {
      const row = mem.users.find((u) => u.id === where.id)
      if (!row) throw new Error("not found")
      Object.assign(row, data)
      return row
    },
  }
  const auditApi = {
    create: async ({ data }: { data: FakeAudit }) => {
      mem.audits.push(data)
      return data
    },
  }
  return {
    prisma: {
      user: userApi,
      auditLog: auditApi,
      $transaction: async <T>(fn: (tx: { user: typeof userApi }) => Promise<T>) =>
        fn({ user: userApi }),
    },
  }
})

import { GET, POST, resetRegisterRateLimit } from "./route"

function postRegister(body: unknown) {
  return POST(
    new NextRequest("http://localhost/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
  )
}

beforeEach(() => {
  mem.nextId = 1
  mem.users = []
  mem.audits = []
  resetRegisterRateLimit()
})

describe("空库首位用户自动管理员引导", () => {
  it("空库时 GET 返回 bootstrap=true，首位注册自动成为 approved admin 并记审计，次位落 pending viewer", async () => {
    const beforeStatus = await GET()
    expect(beforeStatus.status).toBe(200)
    await expect(beforeStatus.json()).resolves.toEqual({ ok: true, bootstrap: true })

    const first = await postRegister({
      username: "first_admin",
      name: "首位管理员",
      password: "Password123",
    })
    expect(first.status).toBe(200)
    await expect(first.json()).resolves.toEqual({
      ok: true,
      bootstrap: true,
      message: "首位管理员账号创建成功，请前往登录",
    })
    expect(mem.users[0]).toMatchObject({
      username: "first_admin",
      role: "admin",
      status: "approved",
    })
    expect(mem.audits).toHaveLength(1)
    expect(mem.audits[0]).toMatchObject({
      entity: "user",
      action: "bootstrap_admin",
      actorId: mem.users[0].id,
    })

    const afterStatus = await GET()
    await expect(afterStatus.json()).resolves.toEqual({ ok: true, bootstrap: false })

    const second = await postRegister({
      username: "second_user",
      name: "普通用户",
      password: "Password123",
    })
    expect(second.status).toBe(200)
    await expect(second.json()).resolves.toEqual({
      ok: true,
      message: "注册成功，请等待管理员批准",
    })
    expect(mem.users[1]).toMatchObject({
      username: "second_user",
      role: "viewer",
      status: "pending",
    })
  })

  it("并发首次注册仅产生一个首位管理员，其余落入 pending viewer", async () => {
    const [r1, r2] = await Promise.all([
      postRegister({ username: "race_a", name: "甲", password: "Password123" }),
      postRegister({ username: "race_b", name: "乙", password: "Password123" }),
    ])
    expect(r1.status).toBe(200)
    expect(r2.status).toBe(200)

    const admins = mem.users.filter((u) => u.role === "admin" && u.status === "approved")
    const pendings = mem.users.filter((u) => u.role === "viewer" && u.status === "pending")
    expect(admins).toHaveLength(1)
    expect(pendings).toHaveLength(1)
  })
})
