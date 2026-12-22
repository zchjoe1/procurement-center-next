// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  jobFindMany: vi.fn(),
  settingFindUnique: vi.fn(),
  settingUpsert: vi.fn(),
  getCertAlerts: vi.fn(),
}))

vi.mock("./db", () => ({
  prisma: {
    user: { findUnique: mocks.userFindUnique },
    jobState: { findMany: mocks.jobFindMany },
    appSetting: {
      findUnique: mocks.settingFindUnique,
      upsert: mocks.settingUpsert,
    },
  },
}))

vi.mock("./cert-alerts", () => ({
  getCertAlerts: mocks.getCertAlerts,
}))

import { getNotificationsForUser, markNotificationsRead } from "./notifications"

const CERT_EMPTY = {
  rows: [],
  count: 0,
  expiredCount: 0,
  urgentCount: 0,
  fetchedAt: "2026-12-21T12:00:00.000Z",
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.userFindUnique.mockResolvedValue({ id: 3, ncPerson: "" })
  mocks.jobFindMany.mockResolvedValue([])
  mocks.settingFindUnique.mockResolvedValue(null)
  mocks.settingUpsert.mockResolvedValue({})
  mocks.getCertAlerts.mockResolvedValue(CERT_EMPTY)
})

describe("getNotificationsForUser", () => {
  it("调度失败、资质过期、未绑工号各自生成一条真实通知", async () => {
    mocks.jobFindMany.mockResolvedValue([
      {
        name: "data-health",
        status: "warn",
        error: "核心表行数偏离基线",
        lastAt: "2026-12-21T10:00:00.000Z",
      },
      { name: "market-sync", status: "ok", error: "", lastAt: "2026-12-21T11:00:00.000Z" },
      { name: "swr-keepalive", status: "shadow", error: "", lastAt: "" },
    ])
    mocks.getCertAlerts.mockResolvedValue({
      ...CERT_EMPTY,
      expiredCount: 2,
      urgentCount: 5,
    })

    const items = await getNotificationsForUser("admin")

    expect(items.map((item) => item.id)).toEqual([
      "profile:nc-person",
      "cert:expired",
      "cert:urgent",
      "job:data-health",
    ])
    const job = items.find((item) => item.id === "job:data-health")!
    expect(job).toMatchObject({
      variant: "destructive",
      title: "数据健康巡检最近一轮未成功",
      body: "核心表行数偏离基线",
      href: "/ledger/controls",
    })
    expect(items.find((item) => item.id === "cert:expired")).toMatchObject({
      title: "2 张供应商资质已过期",
      href: "/ledger/suppliers/cert",
    })
    expect(items.find((item) => item.id === "cert:urgent")).toMatchObject({
      title: "3 张供应商资质 7 天内到期",
      variant: "warning",
    })
    expect(items.every((item) => item.unread)).toBe(true)
  })

  it("已读记录里的通知不再算未读；已绑工号不出绑定提示", async () => {
    mocks.userFindUnique.mockResolvedValue({ id: 7, ncPerson: "000271" })
    mocks.jobFindMany.mockResolvedValue([
      {
        name: "ledger-sync",
        status: "warn",
        error: "桥超时",
        lastAt: "2026-12-21T09:00:00.000Z",
      },
    ])
    mocks.settingFindUnique.mockResolvedValue({
      value: JSON.stringify(["job:ledger-sync"]),
    })

    const items = await getNotificationsForUser("zchjoe")

    expect(items.map((item) => item.id)).toEqual(["job:ledger-sync"])
    expect(items[0].unread).toBe(false)
    expect(mocks.settingFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { key: "notifications.read.7" },
      })
    )
  })

  it("无异常时不编造通知；未登录用户仍看公共调度/资质告警", async () => {
    mocks.userFindUnique.mockResolvedValue({ id: 3, ncPerson: "000271" })
    expect(await getNotificationsForUser("admin")).toEqual([])
    mocks.userFindUnique.mockResolvedValue(null)
    expect(await getNotificationsForUser("")).toEqual([])
  })

  it("资质数据读取失败不影响调度/工号通知", async () => {
    mocks.getCertAlerts.mockRejectedValue(new Error("db locked"))
    const items = await getNotificationsForUser("admin")
    expect(items.map((item) => item.id)).toEqual(["profile:nc-person"])
  })
})

describe("markNotificationsRead", () => {
  it("全部已读：并入已有已读集合后 upsert", async () => {
    mocks.settingFindUnique.mockResolvedValue({
      value: JSON.stringify(["job:ledger-sync"]),
    })
    await markNotificationsRead(3, ["cert:expired", "job:ledger-sync"])

    expect(mocks.settingUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { key: "notifications.read.3" },
        update: {
          value: JSON.stringify(["job:ledger-sync", "cert:expired"]),
        },
      })
    )
  })

  it("Undo（unread=true）把 id 从已读集合移除", async () => {
    mocks.settingFindUnique.mockResolvedValue({
      value: JSON.stringify(["cert:expired", "job:ledger-sync"]),
    })
    await markNotificationsRead(3, ["cert:expired"], true)

    expect(mocks.settingUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: { value: JSON.stringify(["job:ledger-sync"]) },
      })
    )
  })

  it("空 ids 不落库", async () => {
    await markNotificationsRead(3, [])
    expect(mocks.settingUpsert).not.toHaveBeenCalled()
  })
})
