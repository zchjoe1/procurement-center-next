import { NextResponse } from "next/server"

import { prisma } from "@/lib/db"
import type { CertPayload, CertRow } from "@/features/dashboard/ops-types"

/**
 * 供应商资质到期取数口：本地 supplier_doc JOIN supplier，30 天窗口。
 *
 * 迁移说明（2026-11-30）：原先代理老系统 /api/cert-alerts，口径逐条对齐：
 * - 只取 doc_kind='cert'（排除调查评价表 survey）；
 * - 排除已被新证替代的行（superseded_at 非空）；
 * - 只取有到期日的行；daysLeft = ceil((到期 - 现在) / 86400000)，≤30 天入选；
 * - 已过期排最前，其余按剩余天数升序。
 * 资质一天不会变，5 分钟缓存足够。
 */

const TTL_MS = 5 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

let store: { at: number; payload: CertPayload } | null = null

const daysLeft = (dateStr: string): number | null => {
  if (!dateStr) return null
  const t = Date.parse(dateStr)
  if (Number.isNaN(t)) return null
  return Math.ceil((t - Date.now()) / DAY_MS)
}

export async function GET() {
  try {
    if (!store || Date.now() - store.at > TTL_MS) {
      // SupplierDoc 与 Supplier 之间没有 Prisma relation（沿用老库结构），
      // 这里手动 join：先取候选证件，再按 supplierId 批量取供应商名。
      const docs = await prisma.supplierDoc.findMany({
        where: {
          docKind: "cert",
          supersededAt: "",
          expiryDate: { not: "" },
        },
        select: {
          id: true,
          supplierId: true,
          type: true,
          name: true,
          expiryDate: true,
        },
      })
      const supplierIds = [...new Set(docs.map((d) => d.supplierId))]
      const suppliers = supplierIds.length
        ? await prisma.supplier.findMany({
            where: { id: { in: supplierIds } },
            select: { id: true, name: true, designated: true },
          })
        : []
      const supplierMap = new Map(suppliers.map((s) => [s.id, s]))

      const rows: CertRow[] = []
      for (const doc of docs) {
        const left = daysLeft(doc.expiryDate)
        if (left === null || left > 30) continue
        const supplier = supplierMap.get(doc.supplierId)
        rows.push({
          id: doc.id,
          supplier: supplier?.name || "（未登记）",
          type: doc.type ?? "",
          name: doc.name || doc.type || "资质",
          expiryDate: doc.expiryDate,
          daysLeft: left,
          designated: supplier?.designated ?? "",
        })
      }
      rows.sort((a, b) => a.daysLeft - b.daysLeft)

      store = {
        at: Date.now(),
        payload: {
          rows,
          count: rows.length,
          expiredCount: rows.filter((r) => r.daysLeft < 0).length,
          urgentCount: rows.filter((r) => r.daysLeft >= 0 && r.daysLeft <= 7)
            .length,
          fetchedAt: new Date().toISOString(),
        },
      }
    }
    return NextResponse.json(store.payload, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    console.error("资质预警取数失败", error)
    const message = "取数失败，请稍后重试"
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
