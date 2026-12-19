#!/usr/bin/env node
/**
 * 台账三表迁移：contracts / invoices / attachments
 *
 * 源：老采购中心生产库快照（默认 data.prod.sqlite）。
 * 目标：新库的 ledger_contract / ledger_invoice / ledger_attachment。
 *
 * 口径说明：
 * - 金额存「分」（BigInt）：实测合同 182 行、发票 9,858 行带小数，单张最大
 *   3,267 万元 = 3.27e9 分，超过 Prisma Int 的 32 位上限，必须 BigInt。
 * - 不迁 `tax`：合同 8,138 行的 tax 恒等于 amount，是桥把价税合计标成了税额。
 * - `billcode` 在合同里有 30 个重复（一号多行），所以主键用 NC 的 `pk`。
 * - 不做部门过滤：库内只有老版口径的两个部门，全部计入。
 *
 * 重跑安全：先清空三张表再灌。
 */
import { DatabaseSync } from 'node:sqlite'
import { PrismaClient } from '@prisma/client'

const SRC =
  process.env.OLD_PROCUREMENT_DB ||
  './data.prod.sqlite'

const src = new DatabaseSync(SRC, { readOnly: true })
const prisma = new PrismaClient()

const cents = (v) => BigInt(Math.round(Number(v ?? 0) * 100))
const str = (v) => (v == null ? '' : String(v))

const contractRows = src
  .prepare(
    `SELECT pk, billcode, makedate, name, amount, status_code, vendor_pk, vendor_name,
            dept_pk, month, synced_at, maker_pk, maker_name, maker_code,
            pay_term, buy_method, pay_protocol
       FROM ledger_contracts`
  )
  .all()

const invoiceRows = src
  .prepare(
    `SELECT pk, billcode, billdate, amount, status_code, supplier_pk, supplier_name,
            currency, buy_method, month, synced_at, biz_pk, biz_name, biz_code, dept_pk
       FROM ledger_invoices`
  )
  .all()

const attachmentRows = src
  .prepare(
    `SELECT id, kind, billcode, rel_path, file_name, ext, size, sha256, source,
            mail_id, uploader_id, uploader_name, created_at
       FROM ledger_attachments`
  )
  .all()

console.log(
  `源库：合同 ${contractRows.length} / 发票 ${invoiceRows.length} / 附件 ${attachmentRows.length}`
)

await prisma.$executeRawUnsafe('DELETE FROM ledger_attachment')
await prisma.$executeRawUnsafe('DELETE FROM ledger_contract')
await prisma.$executeRawUnsafe('DELETE FROM ledger_invoice')

const CHUNK = 2000
async function insertChunks(rows, fn) {
  for (let i = 0; i < rows.length; i += CHUNK) {
    await fn(rows.slice(i, i + CHUNK))
  }
}

await insertChunks(contractRows, (chunk) =>
  prisma.ledgerContract.createMany({
    data: chunk.map((r) => ({
      pk: str(r.pk),
      billcode: str(r.billcode),
      makedate: str(r.makedate),
      name: str(r.name),
      amountCents: cents(r.amount),
      statusCode: str(r.status_code),
      vendorPk: str(r.vendor_pk),
      vendorName: str(r.vendor_name),
      deptPk: str(r.dept_pk),
      month: str(r.month),
      syncedAt: str(r.synced_at),
      makerPk: str(r.maker_pk),
      makerName: str(r.maker_name),
      makerCode: str(r.maker_code),
      payTerm: str(r.pay_term),
      buyMethod: str(r.buy_method),
      payProtocol: str(r.pay_protocol),
    })),
  })
)
console.log('合同已写入')

await insertChunks(invoiceRows, (chunk) =>
  prisma.ledgerInvoice.createMany({
    data: chunk.map((r) => ({
      pk: str(r.pk),
      billcode: str(r.billcode),
      billdate: str(r.billdate),
      amountCents: cents(r.amount),
      statusCode: str(r.status_code),
      supplierPk: str(r.supplier_pk),
      supplierName: str(r.supplier_name),
      currency: str(r.currency),
      buyMethod: str(r.buy_method),
      month: str(r.month),
      syncedAt: str(r.synced_at),
      bizPk: str(r.biz_pk),
      bizName: str(r.biz_name),
      bizCode: str(r.biz_code),
      deptPk: str(r.dept_pk),
    })),
  })
)
console.log('发票已写入')

await insertChunks(attachmentRows, (chunk) =>
  prisma.ledgerAttachment.createMany({
    data: chunk.map((r) => ({
      id: Number(r.id),
      kind: str(r.kind),
      billcode: str(r.billcode),
      relPath: str(r.rel_path),
      fileName: str(r.file_name),
      ext: str(r.ext),
      size: Number(r.size ?? 0),
      sha256: str(r.sha256),
      source: str(r.source),
      mailId: r.mail_id == null ? null : Number(r.mail_id),
      uploaderId: r.uploader_id == null ? null : Number(r.uploader_id),
      uploaderName: str(r.uploader_name),
      createdAt: str(r.created_at),
    })),
  })
)
console.log('附件已写入')

const count = async () => ({
  contracts: await prisma.ledgerContract.count(),
  invoices: await prisma.ledgerInvoice.count(),
  attachments: await prisma.ledgerAttachment.count(),
})
console.log('新库行数:', await count())

await prisma.$disconnect()
src.close()
