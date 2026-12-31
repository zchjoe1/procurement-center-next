import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("./db", () => ({
  prisma: {
    qualityTest: { findMany: vi.fn(async () => []) },
    qualityTesting: { findMany: vi.fn(async () => []) },
    qualityCategory: { findMany: vi.fn(async () => []) },
    jobState: { findUnique: vi.fn(async () => null) },
    $queryRawUnsafe: vi.fn(async () => [{ ym: "2026-01" }]),
  },
}))

import { prisma } from "./db"
import {
  getQualityBatches,
  invalidateQualitySnapshot,
  qualitySnapshot,
} from "./quality-data"

const testingFindMany = vi.mocked(prisma.qualityTesting.findMany)
const testFindMany = vi.mocked(prisma.qualityTest.findMany)

function testingRow(
  entrustNo: string,
  name: string,
  date: string,
  status?: string
) {
  const columns = ["样品名称", "产地", "规格", "送样日期", "件数"]
  const values: (string | number)[] = [name, "峨眉", "—", date, 2]
  if (status) {
    columns.push("状态")
    values.push(status)
  }
  return {
    entrustNo,
    zhColumns: JSON.stringify(columns),
    rowData: JSON.stringify(values),
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  invalidateQualitySnapshot()
  testFindMany.mockResolvedValue([] as never)
  testingFindMany.mockResolvedValue([
    testingRow("A68009", "75硅铁(药)", "2026-11-27"),
    testingRow("A68010", "盘条H08A", "2026-11-26"),
  ] as never)
})

describe("质量合并列表缓存（P1-2）", () => {
  it("同一年的第二次请求不再全表查在检队列", async () => {
    await qualitySnapshot({ year: "2026" })
    await qualitySnapshot({ year: "2026" })
    expect(testingFindMany).toHaveBeenCalledTimes(1)
  })

  it("请求内按搜索词过滤（委托编号 / 物料名，大小写不敏感）并返回总数", async () => {
    const byEntrust = await qualitySnapshot({ year: "2026", search: "a68009" })
    expect(byEntrust.batchTotal).toBe(1)
    expect(byEntrust.batches[0].entrust_no).toBe("A68009")

    const byMaterial = await qualitySnapshot({ year: "2026", search: "盘条" })
    expect(byMaterial.batchTotal).toBe(1)
    expect(byMaterial.batches[0].entrust_no).toBe("A68010")

    const none = await qualitySnapshot({ year: "2026", search: "不存在" })
    expect(none.batchTotal).toBe(0)
    // 过滤不污染缓存：换个搜索词仍能看到全部
    const all = await qualitySnapshot({ year: "2026" })
    expect(all.batchTotal).toBe(2)
    expect(testingFindMany).toHaveBeenCalledTimes(1)
  })

  it("按 test_date 降序、分页切片；红线只跟已判定批次比", async () => {
    const page1 = await qualitySnapshot({ year: "2026", page: 1, pageSize: 1 })
    expect(page1.batches.map((b) => b.entrust_no)).toEqual(["A68009"])
    expect(page1.batchTotal).toBe(2)
    expect(page1.judgedTotal).toBe(0)
    expect(page1.redline.batchList).toBe(0)

    const page2 = await qualitySnapshot({ year: "2026", page: 2, pageSize: 1 })
    expect(page2.batches.map((b) => b.entrust_no)).toEqual(["A68010"])
  })

  it("getQualityBatches 读取并校验 year：合法年份按该年读，非法年份回落默认年", async () => {
    const ok = await getQualityBatches({ year: "2026", status: "testing" })
    expect(ok.total).toBe(2)

    const invalid = await getQualityBatches({ year: "26", status: "testing" })
    expect(invalid.ok).toBe(true)
  })

  it("在检快照透传 LIMS 状态列（已批准），不改判定与合格率口径", async () => {
    testingFindMany.mockResolvedValue([
      testingRow("A66217", "钒铁", "2026-12-14", "已批准"),
    ] as never)
    const result = await qualitySnapshot({ year: "2026", status: "testing" })
    expect(result.batchTotal).toBe(1)
    expect(result.judgedTotal).toBe(0)
    expect(result.batches[0]).toMatchObject({
      entrust_no: "A66217",
      verdict: "未判定",
      state: "testing",
      limsStatus: "已批准",
    })
  })

  it("失效后下一次请求重新查在检队列", async () => {
    await qualitySnapshot({ year: "2026" })
    invalidateQualitySnapshot()
    await qualitySnapshot({ year: "2026" })
    expect(testingFindMany).toHaveBeenCalledTimes(2)
  })

  it("按 sortBy/sortDir 全量服务端排序，且不污染年度缓存的默认顺序", async () => {
    const byEntrustAsc = await getQualityBatches({
      year: "2026",
      sortBy: "entrust_no",
      sortDir: "asc",
    })
    expect(byEntrustAsc.rows.map((r) => r.entrust_no)).toEqual(["A68009", "A68010"])

    const byEntrustDesc = await getQualityBatches({
      year: "2026",
      sortBy: "entrust_no",
      sortDir: "desc",
    })
    expect(byEntrustDesc.rows.map((r) => r.entrust_no)).toEqual(["A68010", "A68009"])

    const byMaterialAsc = await getQualityBatches({
      year: "2026",
      sortBy: "material",
      sortDir: "asc",
    })
    expect(byMaterialAsc.rows.map((r) => r.material)).toEqual(["75硅铁(药)", "盘条H08A"])

    // 默认仍按缓存的 test_date 降序，排序未原地改缓存
    const cached = await qualitySnapshot({ year: "2026" })
    expect(cached.batches.map((r) => r.entrust_no)).toEqual(["A68009", "A68010"])
    expect(testingFindMany).toHaveBeenCalledTimes(1)
  })
})
