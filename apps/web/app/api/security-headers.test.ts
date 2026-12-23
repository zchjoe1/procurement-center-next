// @vitest-environment node
import { NextRequest } from "next/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>()
  return {
    ...actual,
    getSessionUser: vi.fn().mockResolvedValue(null),
  }
})

import nextConfig from "../../next.config"
import { GET as getPasswordResets } from "./admin/password-resets/route"
import { GET as getAdminUsers } from "./admin/users/route"
import { GET as getAuthMe } from "./auth/me/route"
import { GET as getAuthProfile } from "./auth/profile/route"
import { GET as getBackup } from "./backup/route"
import { GET as getScheduler } from "./scheduler/route"
import { GET as getSearch } from "./search/route"
import { GET as getChannels } from "./settings/channels/route"

describe("安全响应头与敏感接口 Cache-Control: no-store", () => {
  it("Next.js 关闭 X-Powered-By 响应头", () => {
    expect(nextConfig.poweredByHeader).toBe(false)
  })

  const endpoints: { name: string; run: () => Promise<Response> }[] = [
    { name: "/api/auth/me", run: () => getAuthMe(new NextRequest("http://localhost/api/auth/me")) },
    { name: "/api/auth/profile", run: () => getAuthProfile(new NextRequest("http://localhost/api/auth/profile")) },
    { name: "/api/admin/users", run: () => getAdminUsers(new NextRequest("http://localhost/api/admin/users")) },
    { name: "/api/admin/password-resets", run: () => getPasswordResets(new NextRequest("http://localhost/api/admin/password-resets")) },
    { name: "/api/scheduler", run: () => getScheduler(new NextRequest("http://localhost/api/scheduler")) },
    { name: "/api/settings/channels", run: () => getChannels(new NextRequest("http://localhost/api/settings/channels")) },
    { name: "/api/backup", run: () => getBackup(new NextRequest("http://localhost/api/backup")) },
    { name: "/api/search", run: () => getSearch(new NextRequest("http://localhost/api/search?q=test")) },
  ]

  for (const ep of endpoints) {
    it(`${ep.name} 返回 Cache-Control: no-store`, async () => {
      const res = await ep.run()
      expect(res.headers.get("cache-control")).toBe("no-store")
    })
  }
})
