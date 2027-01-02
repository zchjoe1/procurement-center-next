// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { prisma } from "./db"
import { getSupplierDetailById, getSupplierInitial } from "./supplier-data"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
const supplierName = `近五年材料口径测试_${suffix}`
let supplierId = 0

async function addInvoice(ym: string, material: string, cents: number) {
  await prisma.purchaseInvoice.create({
    data: {
      invoiceNo: `INV-${suffix}-${ym}`,
      purchaseMethod: "友好协商",
      invoiceDate: `${ym}-15`,
      ym,
      supplier: supplierName,
      materialCode: material,
      materialName: material,
      totalAmountCents: cents,
      ncPk: `pk-${suffix}-${ym}-${material}`,
      ncLine: "1",
      ncStatus: "3",
      ncSupplierPk: `pk-supplier-${suffix}`,
    },
  })
}

beforeAll(async () => {
  const s = await prisma.supplier.create({
    data: {
      id: 920000 + Math.floor(Math.random() * 70000),
      name: supplierName,
      category: "",
      status: "非定点",
      designated: "非定点",
      contact: "",
      address: "",
      materials: "档案旧料",
      version: 0,
    },
  })
  supplierId = s.id
  // 近五年 = 今年(2027)-4..今年：2023..2027；2022 应被排除。
  await addInvoice("2022-06", "过期旧料", 900000)
  await addInvoice("2025-06", "钨粉", 300000)
  await addInvoice("2026-06", "钼粉", 200000)
})

afterAll(async () => {
  if (supplierId) {
    await prisma.purchaseInvoice.deleteMany({ where: { supplier: supplierName } })
    await prisma.supplier.delete({ where: { id: supplierId } }).catch(() => {})
  }
})

describe("供应材料口径与近 5 年供货额一致", () => {
  it("单家详情汇总近五年发票材料，排除五年外且不依赖当年发票", async () => {
    const detail = await getSupplierDetailById(supplierId)
    expect(detail).not.toBeNull()
    expect(detail!.row.yearMaterials).toEqual(["钨粉", "钼粉"])
    expect(detail!.row.yearMaterialAmounts).toEqual([
      { name: "钨粉", cents: 300000 },
      { name: "钼粉", cents: 200000 },
    ])
    expect(detail!.row.yearSupplyCents).toBe(0)
  })

  it("首屏列表与单家同口径", async () => {
    const initial = await getSupplierInitial()
    const row = initial.rows.find((r) => r.name === supplierName)
    expect(row?.yearMaterials).toEqual(["钨粉", "钼粉"])
  })
})
