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
  let s = String(value ?? "")
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`
  }
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function invoiceWhere(
  query: ListQuery,
  person: string
): Prisma.LedgerInvoiceWhereInput {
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
    AND: [
      {
        OR: [
          { bizCode: person },
          { bizName: person },
          { bizPk: person },
        ],
      },
    ],
  }
}

function contractWhere(
  query: ListQuery,
  person: string
): Prisma.LedgerContractWhereInput {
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
    AND: [
      {
        OR: [
          { makerCode: person },
          { makerName: person },
          { makerPk: person },
        ],
      },
    ],
  }
}

/** 生成带 BOM 的 CSV 文本（Excel 直接打开不乱码）。只导当前登录人工号经手的单据。 */
export async function exportLedgerCsv(
  kind: ExportKind,
  query: ListQuery,
  person: string
): Promise<string> {
  const p = String(person ?? "").trim()
  if (!p) throw new Error("未绑定 NC 工号，无法导出台账")
  if (kind === "invoice") {
    const rows = await prisma.ledgerInvoice.findMany({
      where: invoiceWhere(query, p),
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
    where: contractWhere(query, p),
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
