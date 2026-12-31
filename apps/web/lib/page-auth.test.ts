import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  cookieGet: vi.fn(),
  getSessionUser: vi.fn(),
  redirect: vi.fn((url: string): never => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
  getNotificationsSnapshotForUser: vi.fn(async () => ({ items: [], nowMs: 0 })),
}))

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.cookieGet }),
}))

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}))

vi.mock("@/lib/auth", () => ({
  SESSION_COOKIE: "pc_sid",
  getSessionUser: mocks.getSessionUser,
}))

vi.mock("@/lib/notifications", () => ({
  getNotificationsSnapshotForUser: mocks.getNotificationsSnapshotForUser,
}))

vi.mock("@/components/app-shell/app-shell", () => ({
  AppShell: ({ children }: { children?: unknown }) => children,
}))

vi.mock("@/components/blocks/solution-users-1/page", () => ({
  Page: () => null,
}))

vi.mock("@/features/controls/components/controls-tabs", () => ({
  ControlsTabs: () => null,
}))

import AppLayout from "@/app/(app)/layout"
import AdminLayout from "@/app/(app)/admin/layout"
import AdminUsersPage from "@/app/(app)/admin/users/page"
import ControlsPage from "@/app/(app)/ledger/controls/page"
import { requireAdminPage, requireSessionPage } from "./page-auth"

beforeEach(() => {
  mocks.cookieGet.mockReset()
  mocks.getSessionUser.mockReset()
  mocks.redirect.mockClear()
})

describe("服务端页面/布局纵深鉴权（F-02）", () => {
  it("requireSessionPage：未登录 redirect /sign-in，已登录返回用户", async () => {
    mocks.cookieGet.mockReturnValue(undefined)
    mocks.getSessionUser.mockResolvedValueOnce(null)
    await expect(requireSessionPage()).rejects.toThrow("NEXT_REDIRECT:/sign-in")

    const user = {
      id: 1,
      username: "alice",
      name: "Alice",
      role: "viewer",
      status: "approved",
      ncPerson: "",
      email: "",
    }
    mocks.cookieGet.mockReturnValue({ value: "valid-token" })
    mocks.getSessionUser.mockResolvedValueOnce(user)
    await expect(requireSessionPage()).resolves.toEqual(user)
    expect(mocks.getSessionUser).toHaveBeenLastCalledWith("valid-token")
  })

  it("requireAdminPage：viewer 跳转 /?denied=admin，admin 放行", async () => {
    mocks.cookieGet.mockReturnValue({ value: "viewer-token" })
    mocks.getSessionUser.mockResolvedValueOnce({
      id: 2,
      username: "bob",
      name: "Bob",
      role: "viewer",
      status: "approved",
      ncPerson: "",
      email: "",
    })
    await expect(requireAdminPage()).rejects.toThrow("NEXT_REDIRECT:/?denied=admin")

    const admin = {
      id: 1,
      username: "admin",
      name: "管理员",
      role: "admin",
      status: "approved",
      ncPerson: "",
      email: "",
    }
    mocks.cookieGet.mockReturnValue({ value: "admin-token" })
    mocks.getSessionUser.mockResolvedValueOnce(admin)
    await expect(requireAdminPage()).resolves.toEqual(admin)
  })

  it("(app)/layout.tsx 直接查 getSessionUser，未登录 redirect /sign-in", async () => {
    mocks.cookieGet.mockReturnValue(undefined)
    mocks.getSessionUser.mockResolvedValueOnce(null)
    await expect(
      AppLayout({
        children: null,
        actions: null,
        params: Promise.resolve({}),
      })
    ).rejects.toThrow("NEXT_REDIRECT:/sign-in")
    expect(mocks.getSessionUser).toHaveBeenCalledTimes(1)
  })

  it("/admin/* 与 /ledger/controls 对 viewer 强制拦截，对 admin 放行", async () => {
    const viewer = {
      id: 2,
      username: "bob",
      name: "Bob",
      role: "viewer",
      status: "approved",
      ncPerson: "",
      email: "",
    }
    const admin = {
      id: 1,
      username: "admin",
      name: "管理员",
      role: "admin",
      status: "approved",
      ncPerson: "",
      email: "",
    }
    mocks.cookieGet.mockReturnValue({ value: "tok" })

    mocks.getSessionUser.mockResolvedValueOnce(viewer)
    await expect(AdminLayout({ children: null })).rejects.toThrow(
      "NEXT_REDIRECT:/?denied=admin"
    )

    mocks.getSessionUser.mockResolvedValueOnce(viewer)
    await expect(AdminUsersPage()).rejects.toThrow("NEXT_REDIRECT:/?denied=admin")

    mocks.getSessionUser.mockResolvedValueOnce(viewer)
    await expect(ControlsPage()).rejects.toThrow("NEXT_REDIRECT:/?denied=admin")

    mocks.getSessionUser.mockResolvedValueOnce(admin)
    await expect(AdminLayout({ children: null })).resolves.toBeTruthy()

    mocks.getSessionUser.mockResolvedValueOnce(admin)
    await expect(AdminUsersPage()).resolves.toBeTruthy()

    mocks.getSessionUser.mockResolvedValueOnce(admin)
    await expect(ControlsPage()).resolves.toBeTruthy()
  })
})
