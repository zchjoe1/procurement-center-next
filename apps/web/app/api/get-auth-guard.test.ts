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

import { GET as getCertAlerts } from "./cert-alerts/route"
import { GET as getHomeKpi } from "./home-kpi/route"
import { GET as getInventoryAlerts } from "./inventory-alerts/route"
import { GET as getInventoryRows } from "./inventory-rows/route"
import { GET as getInventorySync } from "./inventory/sync/route"
import { GET as getPlanNew } from "./plan-new/route"
import { GET as getPlanRebuild } from "./plan-rebuild/route"
import { GET as getPriceMaterial } from "./price-trend/material/route"
import { GET as getProcurementTrend } from "./procurement-trend/route"
import { GET as getQualityRows } from "./quality-rows/route"
import { GET as getQualityBatch } from "./quality/batch/route"
import { GET as getQualityRecent } from "./quality/recent/route"
import { GET as getQualitySnapshot } from "./quality/snapshot/route"
import { GET as getStandardById } from "./standards/[id]/route"
import { GET as getStandardsByMaterial } from "./standards/by-material/route"
import { GET as getStandardsFile } from "./standards/file/route"
import { GET as getStandards } from "./standards/route"
import { GET as getSupplierDocFile } from "./suppliers/[id]/docs/[docId]/file/route"
import { GET as getVisitPhoto } from "./suppliers/visit-photo/route"

/**
 * 纵深安全回归：所有受保护业务 GET 路由在绕过 proxy.ts 时，handler 自身必须拒绝未登录请求（401 + no-store）。
 */
describe("GET API handler 层鉴权补齐", () => {
  const cases: { name: string; run: () => Promise<Response> }[] = [
    { name: "/api/cert-alerts", run: () => getCertAlerts(new Request("http://localhost/api/cert-alerts")) },
    { name: "/api/home-kpi", run: () => getHomeKpi(new Request("http://localhost/api/home-kpi")) },
    { name: "/api/inventory-alerts", run: () => getInventoryAlerts(new Request("http://localhost/api/inventory-alerts")) },
    { name: "/api/inventory-rows", run: () => getInventoryRows(new NextRequest("http://localhost/api/inventory-rows?kind=raw")) },
    { name: "/api/inventory/sync", run: () => getInventorySync(new Request("http://localhost/api/inventory/sync?target=product")) },
    { name: "/api/plan-new", run: () => getPlanNew(new Request("http://localhost/api/plan-new")) },
    { name: "/api/plan-rebuild", run: () => getPlanRebuild(new Request("http://localhost/api/plan-rebuild")) },
    { name: "/api/price-trend/material", run: () => getPriceMaterial(new NextRequest("http://localhost/api/price-trend/material?name=萤石")) },
    { name: "/api/procurement-trend", run: () => getProcurementTrend(new Request("http://localhost/api/procurement-trend")) },
    { name: "/api/quality-rows", run: () => getQualityRows(new NextRequest("http://localhost/api/quality-rows")) },
    { name: "/api/quality/batch", run: () => getQualityBatch(new NextRequest("http://localhost/api/quality/batch?entrust=E1")) },
    { name: "/api/quality/recent", run: () => getQualityRecent(new NextRequest("http://localhost/api/quality/recent?material=萤石")) },
    { name: "/api/quality/snapshot", run: () => getQualitySnapshot(new NextRequest("http://localhost/api/quality/snapshot")) },
    {
      name: "/api/standards/[id]",
      run: () =>
        getStandardById(new Request("http://localhost/api/standards/1"), {
          params: Promise.resolve({ id: "1" }),
        }),
    },
    { name: "/api/standards/by-material", run: () => getStandardsByMaterial(new NextRequest("http://localhost/api/standards/by-material?material=萤石")) },
    { name: "/api/standards/file", run: () => getStandardsFile(new Request("http://localhost/api/standards/file?name=a.pdf")) },
    { name: "/api/standards", run: () => getStandards(new Request("http://localhost/api/standards")) },
    {
      name: "/api/suppliers/[id]/docs/[docId]/file",
      run: () =>
        getSupplierDocFile(new NextRequest("http://localhost/api/suppliers/1/docs/1/file"), {
          params: Promise.resolve({ id: "1", docId: "1" }),
        }),
    },
    { name: "/api/suppliers/visit-photo", run: () => getVisitPhoto(new Request("http://localhost/api/suppliers/visit-photo?file=a.jpg")) },
  ]

  for (const c of cases) {
    it(`未登录调用 ${c.name} 返回 401 且带 Cache-Control: no-store`, async () => {
      const res = await c.run()
      expect(res.status).toBe(401)
      expect(res.headers.get("cache-control")).toBe("no-store")
      const body = (await res.json()) as { ok?: boolean; error?: string }
      expect(body.ok).toBe(false)
    })
  }
})
