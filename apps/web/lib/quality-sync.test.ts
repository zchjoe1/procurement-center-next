import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  bridgeGet: vi.fn(),
  upsertTest: vi.fn(async (_args: unknown) => ({})),
  upsertTesting: vi.fn(async (_args: unknown) => ({})),
  aggregate: vi.fn(async () => ({ _max: { id: 0 } })),
  findManyTest: vi.fn(async (_args: { where?: { id?: { gt?: number } }; take?: number }): Promise<{ id: number; month: string; entrustNo: string; sampleNo: string }[]> => []),
  updateTest: vi.fn(async () => ({})),
  findManyTesting: vi.fn(async (_args: { where?: { entrustNo?: { gt?: string } }; take?: number }): Promise<{ entrustNo: string }[]> => []),
  deleteTesting: vi.fn(async (_args: { where: { entrustNo: { notIn: string[] } } }) => ({ count: 0 })),
}))

vi.mock("./quality-bridge", () => ({
  qualityBridgeGet: mocks.bridgeGet,
  rowsOf: (payload: { rows?: unknown[][] }) => payload.rows ?? [],
}))
vi.mock("./db", () => ({
  prisma: {
    qualityTest: {
      aggregate: mocks.aggregate,
      findMany: mocks.findManyTest,
      update: mocks.updateTest,
      upsert: mocks.upsertTest,
      create: vi.fn(async () => ({})),
    },
    qualityTesting: {
      upsert: mocks.upsertTesting,
      findMany: mocks.findManyTesting,
      deleteMany: mocks.deleteTesting,
    },
  },
}))

import { syncQuality } from "./quality-sync"

const CHUNK = 100
const ZH = ["委托编号", "样品名称"]

/** list 桥返回空 → 已判定段什么也不做；只有 intest 段产生写入。 */
function mockBridge(intestRows: unknown[][]) {
  mocks.bridgeGet.mockImplementation(async (url: string) => {
    if (url.includes("/lims/list")) return { rows: [] }
    if (url.includes("/lims/batch")) return []
    if (url.includes("/lims/intest")) return { rows: intestRows, zh_columns: ZH }
    return {}
  })
}

beforeEach(() => {
  mocks.bridgeGet.mockReset()
  mocks.upsertTest.mockClear()
  mocks.upsertTesting.mockClear()
  mocks.aggregate.mockClear()
  mocks.findManyTest.mockReset().mockImplementation(async () => [])
  mocks.updateTest.mockClear()
  mocks.findManyTesting.mockReset().mockImplementation(async () => [])
  mocks.deleteTesting.mockReset().mockImplementation(async () => ({ count: 0 }))
})

afterEach(() => vi.clearAllMocks())

describe("syncQuality 在检队列写入", () => {
  it("全部行都写入且并发峰值不超过 CHUNK", async () => {
    const total = CHUNK * 2 + 17
    const rows = Array.from({ length: total }, (_, i) => [`E${i}`, `样品${i}`])
    mockBridge(rows)

    let inFlight = 0
    let peak = 0
    mocks.upsertTesting.mockImplementation(async () => {
      inFlight++
      peak = Math.max(peak, inFlight)
      await new Promise((r) => setTimeout(r, 0))
      inFlight--
      return {}
    })

    const result = await syncQuality()
    expect(result.ok).toBe(true)
    expect(mocks.upsertTesting).toHaveBeenCalledTimes(total)
    expect(peak).toBeLessThanOrEqual(CHUNK)
    expect(peak).toBeGreaterThan(1) // 批内确实并行，不是全串行
  })

  it("当月 stale 对账按游标分页读完，不一次性取全量", async () => {
    const SCAN_PAGE = 500
    const total = SCAN_PAGE + 7
    // list 回传一批当月行，让 seenByMonth 非空（否则 stale 判定被跳过）
    const today = new Date()
    const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`
    mocks.bridgeGet.mockImplementation(async (url: string) => {
      if (url.includes("/lims/list")) {
        return {
          rows: [
            {
              batch: "A100",
              customer: "品管中心",
              name: "测试料",
              judgeDate: `${ym}-15`,
              result: "合格",
              rowid: "R1",
            },
          ],
        }
      }
      if (url.includes("/lims/batch")) return [{ detail: { samples: [{ id: "S1" }], items: [] } }]
      if (url.includes("/lims/intest")) return { rows: [], zh_columns: ZH }
      return {}
    })
    // 模拟质量表已有 total 行（id 1..total），全部不在 seen 里 ⇒ 都应被标 stale
    const allRows = Array.from({ length: total }, (_, i) => ({
      id: i + 1,
      month: ym,
      entrustNo: "OLD",
      sampleNo: `S${i}`,
    }))
    mocks.findManyTest.mockImplementation(async (args: { where?: { id?: { gt?: number } }; take?: number }) => {
      const cursor = args.where?.id?.gt ?? 0
      const take = args.take ?? SCAN_PAGE
      return allRows.filter((r) => r.id > cursor).slice(0, take)
    })

    const result = await syncQuality()
    expect(result.ok).toBe(true)
    // 三次调用：两页有数据（500 + 7）+ 一次空页终止循环
    expect(mocks.findManyTest).toHaveBeenCalledTimes(3)
    expect(mocks.updateTest).toHaveBeenCalledTimes(total)
    // 每批 take 都等于 SCAN_PAGE，证实没有一次性全量读取
    for (const call of mocks.findManyTest.mock.calls) {
      expect((call[0] as { take: number }).take).toBe(SCAN_PAGE)
    }
  })

  it("在检离队判定按 entrustNo 游标分页读，不漏行", async () => {
    const SCAN_PAGE = 500
    const total = SCAN_PAGE + 3
    const rows = [["KEEP1", "样品1"]]
    mockBridge(rows)
    const allTesting = Array.from({ length: total }, (_, i) => ({ entrustNo: `OLD${String(i).padStart(4, "0")}` }))
    mocks.findManyTesting.mockImplementation(async (args: { where?: { entrustNo?: { gt?: string } }; take?: number }) => {
      const cursor = args.where?.entrustNo?.gt ?? ""
      const take = args.take ?? SCAN_PAGE
      return allTesting.filter((r) => r.entrustNo > cursor).slice(0, take)
    })

    const result = await syncQuality()
    expect(result.ok).toBe(true)
    expect(mocks.findManyTesting).toHaveBeenCalledTimes(3)
    for (const call of mocks.findManyTesting.mock.calls) {
      expect((call[0] as { take: number }).take).toBe(SCAN_PAGE)
    }
    // 全部 OLD 行都进入离队处理（landLeaving 对每行打桥），加 KEEP1 共 total+1 次桥调用
    const batchCalls = mocks.bridgeGet.mock.calls.filter(([url]) => String(url).includes("/lims/batch?batch="))
    expect(batchCalls.length).toBeGreaterThanOrEqual(total)
  })

  it("保留 keep 清理语义：先写完再按 keep 删离队批", async () => {
    const rows = [["E1", "样品1"], ["E2", "样品2"]]
    mockBridge(rows)
    mocks.findManyTesting.mockImplementation(async (args: { where?: { entrustNo?: { gt?: string } } }) => {
      // 遵守游标：cursor 为空时返回 OLD，之后返回空（否则分页循环不会终止）
      if (!args.where?.entrustNo?.gt) return [{ entrustNo: "OLD" }]
      return []
    })

    const order: string[] = []
    mocks.upsertTesting.mockImplementation(async () => {
      order.push("upsert")
      return {}
    })
    mocks.deleteTesting.mockImplementation(async () => {
      order.push("delete")
      return { count: 0 }
    })

    const result = await syncQuality()
    expect(result.ok).toBe(true)
    expect(order.filter((x) => x === "upsert")).toHaveLength(2)
    expect(order.at(-1)).toBe("delete")
    const del = mocks.deleteTesting.mock.calls[0][0]
    // 在检批必须保留；OLD 离队批取数失败 → 留在 pending 下轮重试，同样不删。
    expect(del.where.entrustNo.notIn).toEqual(expect.arrayContaining(["E1", "E2", "OLD"]))
  })

  it("在检队列里已批准的批次直接落地已判定，不留在在检快照", async () => {
    const COLS = [
      "rowid", "batchno", "statusid", "samplemainname", "c4", "factory",
      "c6", "samplestyle", "songdate", "pzdate", "pddate", "presult",
    ]
    const ZH = ["委托编号", "样品名称", "状态"]
    mocks.bridgeGet.mockImplementation(async (url: string) => {
      if (url.includes("/lims/list")) return { rows: [] }
      if (url.includes("/lims/intest")) {
        return {
          zh_columns: ZH,
          rows: [
            ["A1", "样品1", "检测中"],
            ["A2", "样品2", "已批准"],
          ],
        }
      }
      if (url.includes("/lims/batch?batch=A2")) {
        return {
          columns: COLS,
          rows: [["R2", "A2", "已批准", "样品2", "", "产地", "", "规格", "", "", "2026-12-30", "合格"]],
          detail: { samples: [{ id: "A2-1" }], items: [] },
        }
      }
      if (url.includes("/lims/batch")) return []
      return {}
    })

    const result = await syncQuality()
    expect(result.ok).toBe(true)
    // 只有 A1 留在在检；A2 已批准，不当在检写
    expect(mocks.upsertTesting).toHaveBeenCalledTimes(1)
    expect((mocks.upsertTesting.mock.calls[0][0] as { where: { entrustNo: string } }).where.entrustNo).toBe("A1")
    // A2 落地为已判定快照
    expect(mocks.upsertTest).toHaveBeenCalledTimes(1)
    const landed = mocks.upsertTest.mock.calls[0][0] as {
      create: { entrustNo: string; verdict: string; labVerdict: string; testDate: string }
    }
    expect(landed.create).toMatchObject({
      entrustNo: "A2",
      verdict: "合格",
      labVerdict: "合格",
      testDate: "2026-12-30",
    })
    // A2 已从在检快照剔除，只剩 A1 需保留
    expect((mocks.deleteTesting.mock.calls[0]?.[0] as { where: { entrustNo: { notIn: string[] } } })?.where.entrustNo.notIn)
      .toEqual(["A1"])
  })

  it("离队落地按 statusid 列名取状态，列序变化不误判", async () => {
    const ZH = ["委托编号", "样品名称"]
    mocks.bridgeGet.mockImplementation(async (url: string) => {
      if (url.includes("/lims/list")) return { rows: [] }
      if (url.includes("/lims/intest")) return { rows: [], zh_columns: ZH }
      if (url.includes("/lims/batch?batch=OLD1")) {
        // statusid 在第 0 列，不再是历史硬编码的下标 2
        return {
          columns: ["statusid", "pddate", "presult"],
          rows: [["已批准", "2026-12-30", "不合格"]],
          detail: { samples: [{ id: "OLD1-1" }], items: [] },
        }
      }
      if (url.includes("/lims/batch")) return []
      return {}
    })
    mocks.findManyTesting.mockImplementation(async (args: { where?: { entrustNo?: { gt?: string } } }) => {
      if (!args.where?.entrustNo?.gt) return [{ entrustNo: "OLD1" }]
      return []
    })

    const result = await syncQuality()
    expect(result.ok).toBe(true)
    expect(mocks.upsertTest).toHaveBeenCalledTimes(1)
    const landed = mocks.upsertTest.mock.calls[0][0] as {
      create: { entrustNo: string; verdict: string; labVerdict: string }
    }
    expect(landed.create).toMatchObject({ entrustNo: "OLD1", verdict: "不合格", labVerdict: "不合格" })
    // 落地成功 → 不需要留在 pending 保快照
    expect((mocks.deleteTesting.mock.calls[0]?.[0] as { where: { entrustNo: { notIn: string[] } } })?.where.entrustNo.notIn)
      .toEqual([])
  })

  it("在检段请求显式排除已批准状态，让已批准批进入离队落地", async () => {
    mocks.bridgeGet.mockImplementation(async (url: string) => {
      if (url.includes("/lims/list")) return { rows: [] }
      if (url.includes("/lims/intest")) return { rows: [], zh_columns: ZH }
      if (url.includes("/lims/batch")) return []
      return {}
    })

    const result = await syncQuality()
    expect(result.ok).toBe(true)
    const intestines = mocks.bridgeGet.mock.calls
      .map(([url]) => String(url))
      .filter((url) => url.includes("/lims/intest") && !url.includes("&batch="))
    expect(intestines).toHaveLength(1)
    expect(new URL(intestines[0], "http://bridge").searchParams.get("status"))
      .toBe("待评审,检测中,检测完")
  })

  it("离队落地行标记独立来源，不参与当月 stale 对账", async () => {
    const COLS = [
      "rowid", "batchno", "statusid", "samplemainname", "c4", "factory",
      "c6", "samplestyle", "songdate", "pzdate", "pddate", "presult",
    ]
    mocks.bridgeGet.mockImplementation(async (url: string) => {
      if (url.includes("/lims/list")) return { rows: [] }
      if (url.includes("/lims/intest")) return { rows: [], zh_columns: ZH }
      if (url.includes("/lims/batch?batch=OLD2")) {
        return {
          columns: COLS,
          rows: [["R2", "OLD2", "已批准", "样品2", "", "产地", "", "规格", "", "", "2026-12-30", "合格"]],
          detail: { samples: [{ id: "OLD2-1" }], items: [] },
        }
      }
      if (url.includes("/lims/batch")) return []
      return {}
    })
    mocks.findManyTesting.mockImplementation(async (args: { where?: { entrustNo?: { gt?: string } } }) => {
      if (!args.where?.entrustNo?.gt) return [{ entrustNo: "OLD2" }]
      return []
    })

    const result = await syncQuality()
    expect(result.ok).toBe(true)
    expect(mocks.upsertTest).toHaveBeenCalledTimes(1)
    const landed = mocks.upsertTest.mock.calls[0][0] as {
      create: { entrustNo: string; src: string }
    }
    // stale 对账只扫 src: "lims"；离队落地行必须另标来源，否则下一轮被 /lims/list 缺失误杀
    expect(landed.create.src).not.toBe("lims")
    expect(landed.create.src).toBe("lims-approved")
  })

  it("已批准批落地失败时留在在检快照，下轮重试不丢", async () => {
    const ZH = ["委托编号", "样品名称", "状态"]
    mocks.bridgeGet.mockImplementation(async (url: string) => {
      if (url.includes("/lims/list")) return { rows: [] }
      if (url.includes("/lims/intest")) {
        return { zh_columns: ZH, rows: [["A2", "样品2", "已批准"]] }
      }
      if (url.includes("/lims/batch")) return []
      return {}
    })

    const result = await syncQuality()
    expect(result.ok).toBe(true)
    expect(mocks.upsertTesting).not.toHaveBeenCalled()
    expect(mocks.upsertTest).not.toHaveBeenCalled()
    // 桥没给已判定行 → A2 进 pending，清理时保留在检快照
    expect((mocks.deleteTesting.mock.calls[0]?.[0] as { where: { entrustNo: { notIn: string[] } } })?.where.entrustNo.notIn)
      .toEqual(expect.arrayContaining(["A2"]))
  })
})
