// 一次性导入老项目的采购发票明细（用友 NC）到新后端。
//
// 规模：250,825 行，2015-09 ~ 2026-11，630 个供应商、5,989 个物料名。
// 口径：
// - 全部行 src=nc（没有手工录入），货币全是人民币，所以本币字段与外币同值照搬。
// - 金额存「分」（整数，实测单行最大 553 万元，远低于 Int 上限）；
//   数量与单价存原文文本 —— 单位混杂（吨/张/只/个/公斤），跨行求和没有意义，
//   而单价是「金额 ÷ 数量」的商，可能是无限小数，转成整数必然丢尾数。
// - 老库 16 个全空列（合同号、到票日期、汇率、项目、客户、备注…）不迁：
//   当前 NC 版本不回传，建了也是永久空白。
// - 负金额 225 行是 NC 的红冲行，原样保留，统计时不能直接当异常剔除。
//
// 重跑先清空 purchase_invoice。按 id 分段读，避免 25 万行一次性进内存。

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { PrismaClient } from '@prisma/client'

const here = dirname(fileURLToPath(import.meta.url))
const apiDir = resolve(here, '..')
for (const line of readFileSync(resolve(apiDir, '.env'), 'utf8').split('\n')) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim())
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
}

const OLD_DB =
  process.env.OLD_PROCUREMENT_DB ??
  './data.sqlite'

const old = new DatabaseSync(OLD_DB, { readOnly: true })
const str = (v) => (v == null ? '' : String(v))
/** 按给定倍数放大成整数，四舍五入掉浮点噪声。 */
const scaled = (v, factor) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.round(n * factor) : 0
}

const READ =
  process.env.READ_SQL ??
  `SELECT id, invoice_no, purchase_method, invoice_date, supplier, receipt_no,
          material_code, material_name, spec, unit, qty, net_unit_price,
          tax_unit_price, tax_rate, net_amount, tax_amount, total_amount,
          local_net_amount, local_total_amount, local_net_unit_price,
          local_tax_unit_price, order_no, source_file, import_batch, src,
          nc_pk, nc_line, nc_status, nc_supplier_pk, ym
   FROM invoices`

const prisma = new PrismaClient()

await prisma.purchaseInvoice.deleteMany()

const PAGE = 20000
let lastId = 0
let total = 0
const BATCH = 1000

for (;;) {
  const rows = old
    .prepare(`${READ} WHERE id > ? ORDER BY id LIMIT ${PAGE}`)
    .all(lastId)
  if (!rows.length) break
  lastId = Number(rows[rows.length - 1].id)

  const data = rows
    .map((r) => ({
      id: Number(r.id),
      invoiceNo: str(r.invoice_no),
      purchaseMethod: str(r.purchase_method),
      invoiceDate: str(r.invoice_date),
      ym: str(r.ym),
      supplier: str(r.supplier),
      receiptNo: str(r.receipt_no),
      materialCode: str(r.material_code),
      materialName: str(r.material_name),
      spec: str(r.spec),
      unit: str(r.unit),
      qty: str(r.qty),
      netUnitPrice: str(r.net_unit_price),
      taxUnitPrice: str(r.tax_unit_price),
      localNetUnitPrice: str(r.local_net_unit_price),
      localTaxUnitPrice: str(r.local_tax_unit_price),
      taxRateBp: scaled(r.tax_rate, 100),
      netAmountCents: scaled(r.net_amount, 100),
      taxAmountCents: scaled(r.tax_amount, 100),
      totalAmountCents: scaled(r.total_amount, 100),
      localNetAmountCents: scaled(r.local_net_amount, 100),
      localTotalAmountCents: scaled(r.local_total_amount, 100),
      orderNo: str(r.order_no),
      sourceFile: str(r.source_file),
      importBatch: str(r.import_batch),
      src: str(r.src) || 'nc',
      ncPk: str(r.nc_pk),
      ncLine: str(r.nc_line),
      ncStatus: str(r.nc_status),
      ncSupplierPk: str(r.nc_supplier_pk),
    }))
    .filter((r) => r.id > 0)

  for (let i = 0; i < data.length; i += BATCH) {
    await prisma.purchaseInvoice.createMany({ data: data.slice(i, i + BATCH) })
  }
  total += data.length
  console.log(`imported ${total} (last id ${lastId})`)
}

const count = await prisma.purchaseInvoice.count()
const sum = await prisma.purchaseInvoice.aggregate({
  _sum: { totalAmountCents: true, netAmountCents: true, taxAmountCents: true },
})
console.log(`done: ${count} rows`)
console.log(
  `amount(元): total ${(sum._sum.totalAmountCents ?? 0) / 100}, ` +
    `net ${(sum._sum.netAmountCents ?? 0) / 100}, ` +
    `tax ${(sum._sum.taxAmountCents ?? 0) / 100}`
)
await prisma.$disconnect()
