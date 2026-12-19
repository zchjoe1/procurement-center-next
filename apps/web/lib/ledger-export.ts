import type { Prisma } from "@prisma/client"

import { prisma } from "@/lib/db"
import { contractStatusZh, invoiceStatusZh, type ListQuery } from "@/lib/ledger-service"

/**
 * 台账导出 CSV（合同 / 发票）。
 *
 * 口径与列表一致：month / status / q 三个筛选，搜索时不带 month 由调用方决定；
 * 导全量命中行（不分页、默认按业务日期倒序，与老项目 exportCsv 一致）。
 * 合同不导「税额」列：桥把价税合计标成的字段恒等于金额，老系统也不导。
 */

export type ExportKind = "contract" | "invoice"

function csvCell(value: unknown): string {
  const s = String(value ?? "")
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function invoiceWhere(query: ListQuery): Prisma.LedgerInvoiceWhereInput {
  return {
    ...(query.month ? { month: String(query.month) } : {}),
    ...(query.status ? { statusCode: String(query.status) } : {}),
    ...(query.q
      ? {
          OR: [
            { billcode: { contains: String(query.q) } },
            { supplierName: { contains: String(query.q) } },
          ],
        }
      : {}),
  }
}

function contractWhere(query: ListQuery): Prisma.LedgerContractWhereInput {
  return {
    ...(query.month ? { month: String(query.month) } : {}),
    ...(query.status ? { statusCode: String(query.status) } : {}),
    ...(query.q
      ? {
          OR: [
            { billcode: { contains: String(query.q) } },
            { name: { contains: String(query.q) } },
            { vendorName: { contains: String(query.q) } },
          ],
        }
      : {}),
  }
}

/** 生成带 BOM 的 CSV 文本（Excel 直接打开不乱码）。 */
export async function exportLedgerCsv(
  kind: ExportKind,
  query: ListQuery
): Promise<string> {
  if (kind === "invoice") {
    const rows = await prisma.ledgerInvoice.findMany({
      where: invoiceWhere(query),
      orderBy: { billdate: "desc" },
      select: {
        billcode: true,
        billdate: true,
        supplierName: true,
        amountCents: true,
        statusCode: true,
        currency: true,
        buyMethod: true,
        bizName: true,
        month: true,
      },
    })
    const head = ["发票单号", "日期", "供应商", "价税合计", "状态", "币种", "采购方式", "业务员", "月份"]
    const table: (string | number)[][] = [
      head,
      ...rows.map((r) => [
        r.billcode,
        r.billdate,
        r.supplierName,
        Number(r.amountCents) / 100,
        invoiceStatusZh(r.statusCode),
        r.currency,
        r.buyMethod,
        r.bizName,
        r.month,
      ]),
    ]
    return "\uFEFF" + table.map((cells) => cells.map(csvCell).join(",")).join("\r\n") + "\r\n"
  }

  const rows = await prisma.ledgerContract.findMany({
    where: contractWhere(query),
    orderBy: { makedate: "desc" },
    select: {
      billcode: true,
      makedate: true,
      name: true,
      vendorName: true,
      amountCents: true,
      statusCode: true,
      month: true,
    },
  })
  const head = ["合同单号", "签订日", "合同名称", "供应商", "价税合计", "状态", "月份"]
  const table: (string | number)[][] = [
    head,
    ...rows.map((r) => [
      r.billcode,
      r.makedate,
      r.name,
      r.vendorName,
      Number(r.amountCents) / 100,
      contractStatusZh(r.statusCode),
      r.month,
    ]),
  ]
  return "\uFEFF" + table.map((cells) => cells.map(csvCell).join(",")).join("\r\n") + "\r\n"
}
