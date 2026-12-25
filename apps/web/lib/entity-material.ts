import { prisma } from "@/lib/db"

export type MaterialEntity = {
  id: string
  code: string
  name: string
  spec: string
  category: string
  kind: string
  qtyTon: number
  safetyTon: number
  gapTon: number
  batchTon: number
  outQtyTon: number
  outPrevMonthTon: number
  status: string
  updatedAt: string
  stockRows: Array<{
    id: string
    code: string
    name: string
    spec: string
    category: string
    qtyTon: number
    safetyTon: number
    gapTon: number
    status: string
  }>
  standards: Array<{
    id: number
    standardNo: string
    materialName: string
    grade: string
    status: string
  }>
  priceSeries: Array<{ ym: string; price: number; qty: number; rows: number }>
  priceBySupplier: Array<{ supplier: string; price: number; qty: number; rows: number }>
  latestPurchase: { date: string; supplier: string; price: number; spec: string } | null
  avgPrice12m: number | null
  purchaseRows: number
  stockSeries: Array<{ date: string; qty: number }>
  suppliers: Array<{
    id: number
    name: string
    category: string
    status: string
    materials: string
  }>
  supplierMatchKeyword: string
}

const ton = (kg: number) => Math.round(kg / 100) / 10
const priceOf = (cents: number, qty: number) =>
  qty > 0 ? Math.round((cents / 100 / qty) * 100) / 100 : 0

function nameKeyword(name: string): string {
  const han = name.match(/[\u4e00-\u9fa5]{2,}/g)
  if (!han?.length) return name.trim()
  return han.sort((a, b) => b.length - a.length)[0]
}

export async function getMaterialEntity(id: string): Promise<MaterialEntity | null> {
  const item = await prisma.inventoryItem.findUnique({ where: { id } })
  if (!item) return null

  const keyword = nameKeyword(item.name)
  const now = new Date()
  const startYm = new Date(now.getFullYear() - 1, now.getMonth(), 1)
    .toISOString()
    .slice(0, 7)
  const sinceDate = new Date(now.getTime() - 30 * 86400_000)
    .toISOString()
    .slice(0, 10)

  const [stockRows, standardRows, invoices, snaps, suppliers] = await Promise.all([
    prisma.inventoryItem.findMany({
      where: { code: item.code, kind: item.kind },
      orderBy: { categoryCode: "asc" },
      select: {
        id: true, code: true, name: true, spec: true, category: true,
        qtyKg: true, safetyKg: true, gapKg: true, status: true,
      },
    }),
    prisma.materialStandard.findMany({
      where: { materialName: { contains: keyword } },
      select: { id: true, standardNo: true, materialName: true, grade: true, status: true },
      take: 20,
    }),
    prisma.purchaseInvoice.findMany({
      where: { materialName: item.name, ym: { gte: startYm } },
      orderBy: { invoiceDate: "desc" },
      select: {
        invoiceDate: true, ym: true, supplier: true, spec: true, unit: true,
        qty: true, taxUnitPrice: true, totalAmountCents: true,
      },
    }),
    prisma.inventoryItemDay.findMany({
      where: { code: item.code },
      orderBy: { snapDate: "asc" },
      select: { snapDate: true, qtyKg: true },
    }),
    prisma.supplier.findMany({
      where: { materials: { contains: item.name } },
      select: { id: true, name: true, category: true, status: true, materials: true },
      orderBy: { name: "asc" },
    }),
  ])

  // 单位防护：NC 发票 qty 单位混杂（吨/张/只/公斤），只纳入能确认为元/吨的行。
  // 1) 原文单位明确且非「吨」→ 排除；2) 金额÷数量须与含税单价原文吻合（±2%）。
  const valid = invoices.filter((r) => {
    const qty = Number(r.qty || 0)
    const tp = Number(r.taxUnitPrice || 0)
    if (qty <= 0 || r.totalAmountCents <= 0 || tp <= 0) return false
    if (r.unit && r.unit !== "吨") return false
    return Math.abs(r.totalAmountCents / 100 / qty - tp) / tp < 0.02
  })
  const byYm = new Map<string, { qty: number; amt: number; rows: number }>()
  const bySupplier = new Map<string, { qty: number; amt: number; rows: number }>()
  let totalQty = 0
  let totalAmt = 0
  for (const r of valid) {
    const qty = Number(r.qty)
    const amt = r.totalAmountCents
    totalQty += qty
    totalAmt += amt
    const a = byYm.get(r.ym) ?? { qty: 0, amt: 0, rows: 0 }
    a.qty += qty; a.amt += amt; a.rows++
    byYm.set(r.ym, a)
    if (r.invoiceDate >= sinceDate) {
      const s = bySupplier.get(r.supplier) ?? { qty: 0, amt: 0, rows: 0 }
      s.qty += qty; s.amt += amt; s.rows++
      bySupplier.set(r.supplier, s)
    }
  }

  const priceSeries = [...byYm]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-12)
    .map(([ym, v]) => ({
      ym,
      price: priceOf(v.amt, v.qty),
      qty: Math.round(v.qty * 10) / 10,
      rows: v.rows,
    }))

  const priceBySupplier = [...bySupplier]
    .map(([supplier, v]) => ({
      supplier,
      price: priceOf(v.amt, v.qty),
      qty: Math.round(v.qty * 10) / 10,
      rows: v.rows,
    }))
    .sort((a, b) => a.price - b.price)

  const latest = valid.find((r) => Number(r.taxUnitPrice) > 0)
  const latestPurchase = latest
    ? {
        date: latest.invoiceDate,
        supplier: latest.supplier,
        price: Number(latest.taxUnitPrice),
        spec: latest.spec,
      }
    : null

  const stockSeries = snaps
    .slice(-12)
    .map((s) => ({ date: s.snapDate.slice(5), qty: ton(s.qtyKg) }))

  const standards = standardRows.sort((a, b) => {
    const bNo = /B\s*(\d+)/.exec(a.standardNo)
    const bNb = /B\s*(\d+)/.exec(b.standardNo)
    const ya = /-(\d{4})([A-Z]?)/.exec(a.standardNo)
    const yb = /-(\d{4})([A-Z]?)/.exec(b.standardNo)
    return (
      (bNo ? Number(bNo[1]) : 1_000_000) - (bNb ? Number(bNb[1]) : 1_000_000) ||
      (ya ? Number(ya[1]) : 0) - (yb ? Number(yb[1]) : 0) ||
      (ya?.[2] ? 1 : 0) - (yb?.[2] ? 1 : 0) ||
      a.id - b.id
    )
  })

  return {
    id: item.id,
    code: item.code,
    name: item.name,
    spec: item.spec,
    category: item.category,
    kind: item.kind,
    qtyTon: ton(item.qtyKg),
    safetyTon: ton(item.safetyKg),
    gapTon: ton(item.gapKg),
    batchTon: ton(item.batchKg),
    outQtyTon: ton(item.outQtyKg),
    outPrevMonthTon: ton(item.outPrevMonthKg),
    status: item.status,
    updatedAt: item.updatedAt,
    stockRows: stockRows.map((r) => ({
      id: r.id, code: r.code, name: r.name, spec: r.spec, category: r.category,
      qtyTon: ton(r.qtyKg), safetyTon: ton(r.safetyKg), gapTon: ton(r.gapKg), status: r.status,
    })),
    standards,
    priceSeries,
    priceBySupplier,
    latestPurchase,
    avgPrice12m: totalQty > 0 ? priceOf(totalAmt, totalQty) : null,
    purchaseRows: valid.length,
    stockSeries,
    suppliers,
    supplierMatchKeyword: item.name,
  }
}
