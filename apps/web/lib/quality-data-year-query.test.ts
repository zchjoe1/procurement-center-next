import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("./db", () => ({
  prisma: {
    qualityTest: { findMany: vi.fn(async () => []) },
    qualityTesting: { findMany: vi.fn(async () => []) },
    qualityCategory: { findMany: vi.fn(async () => []) },
    jobState: { findUnique: vi.fn(async () => null) },
  },
}))

import { prisma } from "./db"
import { invalidateQualitySnapshot, qualitySnapshot } from "./quality-data"

const findMany = vi.mocked(prisma.qualityTest.findMany)

beforeEach(() => {
  vi.clearAllMocks()
  invalidateQualitySnapshot()
})

describe("按年质量快照读取", () => {
  it("只查请求年份的月份，不读全表；保留 stale_at 红线和分页大小", async () => {
    findMany.mockResolvedValue([] as never)

    await qualitySnapshot({ year: "2026" })

    expect(findMany).toHaveBeenCalled()
    for (const call of findMany.mock.calls) {
      const args = call[0] as {
        where: { id: { gt: number }; month: { not: string; startsWith?: string }; staleAt: null }
        take: number
      }
      expect(args.where.month).toEqual({ not: "", startsWith: "2026" })
      expect(args.where.staleAt).toBeNull()
      expect(args.take).toBe(500)
    }
  })
})
