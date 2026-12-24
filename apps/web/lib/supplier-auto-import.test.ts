import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getRecentInvoiceSuppliers: vi.fn(),
  supplierFindMany: vi.fn(),
  aliasFindMany: vi.fn(),
  settingFindUnique: vi.fn(),
  settingUpsert: vi.fn(),
  executeRawUnsafe: vi.fn(),
}))

vi.mock("@/lib/supplier-alias", () => ({
  getRecentInvoiceSuppliers: mocks.getRecentInvoiceSuppliers,
}))

vi.mock("@/lib/db", () => ({
  prisma: {
    supplier: { findMany: mocks.supplierFindMany },
    supplierAlias: { findMany: mocks.aliasFindMany },
    appSetting: {
      findUnique: mocks.settingFindUnique,
      upsert: mocks.settingUpsert,
    },
    $executeRawUnsafe: mocks.executeRawUnsafe,
  },
}))

import {
  AUTO_IMPORT_IGNORED_KEY,
  ignoreAutoImportSupplier,
  parseIgnoredNames,
  syncRecentInvoiceSuppliers,
} from "./supplier-auto-import"

beforeEach(() => {
  mocks.getRecentInvoiceSuppliers.mockReset()
  mocks.supplierFindMany.mockReset()
  mocks.aliasFindMany.mockReset()
  mocks.settingFindUnique.mockReset()
  mocks.settingUpsert.mockReset()
  mocks.executeRawUnsafe.mockReset()
})

describe("supplier-auto-import 防删后复活与别名去重", () => {
  it("跳过已存在供应商、已绑定别名与已删除忽略名单，仅插入真正缺失的抬头", async () => {
    mocks.getRecentInvoiceSuppliers.mockResolvedValue([
      { name: "已有供应商", cents: 1000, docs: 1, materials: ["萤石"] },
      { name: "代理商开票抬头", cents: 2000, docs: 2, materials: ["金红石"] },
      { name: "已删除空壳抬头", cents: 3000, docs: 3, materials: ["大理石"] },
      { name: "新出现抬头", cents: 4000, docs: 4, materials: ["硅铁", "锰铁"] },
    ])
    mocks.supplierFindMany.mockResolvedValue([{ name: "已有供应商" }])
    mocks.aliasFindMany.mockResolvedValue([{ alias: "代理商开票抬头" }])
    mocks.settingFindUnique.mockResolvedValue({
      value: JSON.stringify(["已删除空壳抬头"]),
    })
    mocks.executeRawUnsafe.mockResolvedValue(1)

    const inserted = await syncRecentInvoiceSuppliers()
    expect(inserted).toBe(1)
    expect(mocks.executeRawUnsafe).toHaveBeenCalledTimes(1)
    expect(mocks.executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining("INSERT OR IGNORE INTO supplier"),
      "新出现抬头",
      "硅铁、锰铁"
    )
  })

  it("ignoreAutoImportSupplier 幂等写入 app_setting 忽略列表", async () => {
    mocks.settingFindUnique.mockResolvedValue({
      value: JSON.stringify(["旧空壳"]),
    })
    mocks.settingUpsert.mockResolvedValue({})

    const fakeClient = {
      appSetting: {
        findUnique: mocks.settingFindUnique,
        upsert: mocks.settingUpsert,
      },
    } as unknown as Parameters<typeof ignoreAutoImportSupplier>[0]

    await ignoreAutoImportSupplier(fakeClient, "新删空壳")
    expect(mocks.settingUpsert).toHaveBeenCalledWith({
      where: { key: AUTO_IMPORT_IGNORED_KEY },
      create: {
        key: AUTO_IMPORT_IGNORED_KEY,
        value: JSON.stringify(["旧空壳", "新删空壳"]),
      },
      update: {
        value: JSON.stringify(["旧空壳", "新删空壳"]),
      },
    })

    // 重复加入时不重复写库
    mocks.settingUpsert.mockClear()
    await ignoreAutoImportSupplier(fakeClient, "旧空壳")
    expect(mocks.settingUpsert).not.toHaveBeenCalled()
  })

  it("parseIgnoredNames 遇到损坏 JSON 安全回退空集合", () => {
    expect([...parseIgnoredNames("not-json")]).toEqual([])
    expect([...parseIgnoredNames(null)]).toEqual([])
    expect([...parseIgnoredNames('["A", "", 123, "B"]')]).toEqual(["A", "B"])
  })
})
