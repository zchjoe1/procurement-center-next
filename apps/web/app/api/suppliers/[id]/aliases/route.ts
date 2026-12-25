import { NextRequest, NextResponse } from "next/server"

import { LIST_LIMITS } from "@/lib/query-limits"

import { prisma } from "@/lib/db"
import { requireAdmin, requireAdminUser } from "@/lib/require-admin"
import {
  getRecentInvoiceSuppliers,
  getSupplierAliasMap,
} from "@/lib/supplier-alias"

/**
 * 供应商开票抬头别名（管理员 + 写开关）。
 * GET：当前供应商已绑定的别名（含近三年并入金额/张数）+ 近三年发票抬头候选
 *      （排除已绑定的与自身名称，标出已有独立档案的抬头，未建档的排前）。
 * POST：新增别名（alias 全局唯一）；DELETE：?aliasId= 解除绑定。
 * 匹配逻辑在 lib/supplier-data.ts getYearSupplyBySupplier（别名优先、再同名）。
 */

export const dynamic = "force-dynamic"
const NO_STORE = { "Cache-Control": "no-store" } as const

function writesEnabled(): boolean {
  return /^(1|true|yes|on)$/i.test(process.env.ALLOW_SUPPLIER_WRITES ?? "")
}

function parseId(value: string): number | null {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const id = parseId((await params).id)
  if (!id) {
    return NextResponse.json(
      { ok: false, error: "供应商 id 不合法" },
      { status: 400, headers: NO_STORE }
    )
  }
  const supplier = await prisma.supplier.findUnique({
    where: { id },
    select: { id: true, name: true },
  })
  if (!supplier) {
    return NextResponse.json(
      { ok: false, error: "供应商不存在" },
      { status: 404, headers: NO_STORE }
    )
  }

  const [aliases, aliasMap, invoiceSuppliers, suppliers] = await Promise.all([
    prisma.supplierAlias.findMany({
      where: { supplierId: id },
      orderBy: { id: "asc" },
      take: LIST_LIMITS.supplierAliases,
      select: { id: true, alias: true },
    }),
    getSupplierAliasMap(),
    getRecentInvoiceSuppliers(),
    prisma.supplier.findMany({ select: { name: true } }),
  ])
  const supplierNames = new Set(suppliers.map((row) => row.name))
  const invoiceByName = new Map(invoiceSuppliers.map((row) => [row.name, row]))
  const aliasRows = aliases.map((row) => ({
    ...row,
    cents: invoiceByName.get(row.alias)?.cents ?? 0,
    docs: invoiceByName.get(row.alias)?.docs ?? 0,
  }))
  // 已有独立档案的抬头仍可关联（母公司/代理公司归并场景），但须标出并二次确认，
  // 避免把别家发票金额、材料、张数无声搬进本供应商。
  const candidates = invoiceSuppliers
    .filter((row) => row.name !== supplier.name && !aliasMap.has(row.name))
    .map((row) => ({
      name: row.name,
      cents: row.cents,
      docs: row.docs,
      hasProfile: supplierNames.has(row.name),
    }))
    .sort((a, b) => Number(a.hasProfile) - Number(b.hasProfile))

  return NextResponse.json(
    { ok: true, aliases: aliasRows, candidates },
    { headers: NO_STORE }
  )
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminUser(request)
  if (!auth.ok) return auth.response
  const actor = auth.user
  if (!writesEnabled()) {
    return NextResponse.json(
      { ok: false, error: "抬头关联功能尚未开启（需设置 ALLOW_SUPPLIER_WRITES=1）" },
      { status: 503, headers: NO_STORE }
    )
  }
  const id = parseId((await params).id)
  if (!id) {
    return NextResponse.json(
      { ok: false, error: "供应商 id 不合法" },
      { status: 400, headers: NO_STORE }
    )
  }
  let body: { alias?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { ok: false, error: "请求格式错误" },
      { status: 400, headers: NO_STORE }
    )
  }
  const alias = typeof body?.alias === "string" ? body.alias.trim() : ""
  if (!alias) {
    return NextResponse.json(
      { ok: false, error: "请输入要关联的开票抬头" },
      { status: 400, headers: NO_STORE }
    )
  }
  if (alias.length > 120) {
    return NextResponse.json(
      { ok: false, error: "开票抬头过长（最多 120 字）" },
      { status: 400, headers: NO_STORE }
    )
  }

  const supplier = await prisma.supplier.findUnique({
    where: { id },
    select: { id: true, name: true },
  })
  if (!supplier) {
    return NextResponse.json(
      { ok: false, error: "供应商不存在" },
      { status: 404, headers: NO_STORE }
    )
  }
  if (alias === supplier.name) {
    return NextResponse.json(
      { ok: false, error: "发票抬头与本供应商名称相同，无需关联" },
      { status: 400, headers: NO_STORE }
    )
  }

  const existing = await prisma.supplierAlias.findUnique({
    where: { alias },
    select: { id: true, supplierId: true },
  })
  if (existing) {
    if (existing.supplierId === id) {
      return NextResponse.json(
        { ok: false, error: "该抬头已经关联到本供应商" },
        { status: 409, headers: NO_STORE }
      )
    }
    const owner = await prisma.supplier.findUnique({
      where: { id: existing.supplierId },
      select: { name: true },
    })
    return NextResponse.json(
      {
        ok: false,
        error: `该抬头已关联到「${owner?.name ?? "其他供应商"}」，请先解除`,
      },
      { status: 409, headers: NO_STORE }
    )
  }

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.supplierAlias.create({
      data: { supplierId: id, alias },
      select: { id: true, alias: true },
    })
    await tx.auditLog.create({
      data: {
        entity: "supplier_alias",
        entityId: String(row.id),
        action: "create",
        actorId: actor.id,
        actorName: actor.name || actor.username,
        before: JSON.stringify({}),
        after: JSON.stringify({ supplierId: id, alias }),
      },
    })
    return row
  })
  return NextResponse.json({ ok: true, alias: created }, { headers: NO_STORE })
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminUser(request)
  if (!auth.ok) return auth.response
  const actor = auth.user
  if (!writesEnabled()) {
    return NextResponse.json(
      { ok: false, error: "抬头关联功能尚未开启（需设置 ALLOW_SUPPLIER_WRITES=1）" },
      { status: 503, headers: NO_STORE }
    )
  }
  const id = parseId((await params).id)
  const aliasId = parseId(request.nextUrl.searchParams.get("aliasId") ?? "")
  if (!id || !aliasId) {
    return NextResponse.json(
      { ok: false, error: "参数不合法" },
      { status: 400, headers: NO_STORE }
    )
  }
  const row = await prisma.supplierAlias.findFirst({
    where: { id: aliasId, supplierId: id },
  })
  if (!row) {
    return NextResponse.json(
      { ok: false, error: "别名不存在" },
      { status: 404, headers: NO_STORE }
    )
  }
  await prisma.$transaction(async (tx) => {
    await tx.supplierAlias.delete({ where: { id: aliasId } })
    await tx.auditLog.create({
      data: {
        entity: "supplier_alias",
        entityId: String(aliasId),
        action: "delete",
        actorId: actor.id,
        actorName: actor.name || actor.username,
        before: JSON.stringify({ supplierId: id, alias: row.alias }),
        after: JSON.stringify({}),
      },
    })
  })
  return NextResponse.json({ ok: true }, { headers: NO_STORE })
}
