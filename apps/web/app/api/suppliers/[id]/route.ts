import { designatedOf, supplierUpdateSchema } from "@pcn/contracts"
import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { requireAdmin } from "@/lib/require-admin"
import { getSupplierInitial } from "@/lib/supplier-data"
import { suppliersToEvents } from "@/lib/supplier-events"

/**
 * 供应商档案编辑（写操作试点）。
 *
 * 顺序：权限（401/403）→ 总开关（503）→ 字段校验（400）→ 存在性（404）
 * → 乐观锁（409）→ 事务内更新 + 审计（200）。
 *
 * ⛔ 写操作默认关闭：`ALLOW_SUPPLIER_WRITES` 未设置时为关，生产上线前必须由
 *    用户单独批准后再设。只影响本接口，不影响任何读接口。
 * ⛔ 名称、rating、lead_time 不在第一批（名称是考察/产地的隐式关联键）；电话已补入。
 * ⛔ status 与 designated 两列必须同写（老库就各存一份，只写一个立刻不一致）。
 */

export const dynamic = "force-dynamic"

const NO_STORE = { "Cache-Control": "no-store" } as const

function writesEnabled(): boolean {
  return /^(1|true|yes|on)$/i.test(process.env.ALLOW_SUPPLIER_WRITES ?? "")
}

function shape(row: {
  id: number
  name: string
  category: string
  status: string
  designated: string
  contact: string
  phone: string
  address: string
  materials: string
  version: number
}) {
  return {
    id: String(row.id),
    name: row.name,
    category: row.category,
    status: row.status,
    designated: row.designated,
    contact: row.contact,
    phone: row.phone,
    address: row.address,
    materials: row.materials,
    version: row.version,
  }
}

const SNAPSHOT_FIELDS = [
  "name",
  "category",
  "status",
  "designated",
  "contact",
  "phone",
  "address",
  "materials",
] as const

function snapshot(row: Record<(typeof SNAPSHOT_FIELDS)[number], string>) {
  return Object.fromEntries(SNAPSHOT_FIELDS.map((key) => [key, row[key]]))
}

/**
 * 供应商详情（只读）：首屏摘要事件按需补全用（性能审计 A2）。
 * 返回与列表事件 supplier 字段同构的完整对象（年度分材料金额 / 近5年 / 资质 / 考察）。
 * 权限：任意已登录用户可读（与 /ledger/suppliers 页面一致）；未登录 401，非法 id 400，不存在 404。
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!user) {
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401, headers: NO_STORE })
  }
  const { id } = await params
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ ok: false, error: "供应商编号无效" }, { status: 400, headers: NO_STORE })
  }
  const initial = await getSupplierInitial()
  const row = initial.rows.find((item) => item.id === id)
  if (!row) {
    return NextResponse.json({ ok: false, error: "供应商不存在" }, { status: 404, headers: NO_STORE })
  }
  const supplier = suppliersToEvents([row], initial.details)[0]?.supplier ?? null
  return NextResponse.json({ ok: true, supplier }, { headers: NO_STORE })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // 1) 权限：未登录 401、非 admin 403。
  const denied = await requireAdmin(request)
  if (denied) return denied

  // 2) 总开关：默认关，关闭时给出可读中文提示。
  if (!writesEnabled()) {
    return NextResponse.json(
      {
        ok: false,
        error: "供应商编辑功能尚未开启（需设置 ALLOW_SUPPLIER_WRITES=1）",
      },
      { status: 503, headers: NO_STORE }
    )
  }

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json(
      { ok: false, error: "供应商 id 不合法" },
      { status: 400, headers: NO_STORE }
    )
  }

  // 3) 字段校验：与前端同一份 Zod schema。
  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json(
      { ok: false, error: "请求格式错误" },
      { status: 400, headers: NO_STORE }
    )
  }
  const parsed = supplierUpdateSchema.safeParse(payload)
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "字段校验未通过",
        issues: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400, headers: NO_STORE }
    )
  }
  const input = parsed.data

  // 4) 存在性。
  const existing = await prisma.supplier.findUnique({ where: { id } })
  if (!existing) {
    return NextResponse.json(
      { ok: false, error: "供应商不存在" },
      { status: 404, headers: NO_STORE }
    )
  }

  // 5) 乐观锁：客户端读到的版本与服务端不一致 → 409 + 最新值。
  if (existing.version !== input.version) {
    return NextResponse.json(
      {
        ok: false,
        conflict: true,
        error: "该供应商已被其他人修改，已刷新最新数据，请重试",
        supplier: shape(existing),
      },
      { status: 409, headers: NO_STORE }
    )
  }

  // 审计的操作者：requireAdmin 已校验，这里取出来落库。
  const actor = await getSessionUser(
    tokenFromCookie(request.headers.get("cookie"))
  )
  if (!actor) {
    return NextResponse.json(
      { ok: false, error: "未登录" },
      { status: 401, headers: NO_STORE }
    )
  }

  const before = snapshot(existing)
  const nextVersion = existing.version + 1

  // 6) 事务：条件更新（version 作 where 条件，杜绝后写覆盖）+ 审计。
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.supplier.updateMany({
      where: { id, version: input.version },
      data: {
        category: input.category,
        status: input.status,
        designated: designatedOf(input.status),
        contact: input.contact,
        phone: input.phone,
        address: input.address,
        materials: input.materials,
        version: nextVersion,
      },
    })
    if (result.count === 0) return null

    const row = await tx.supplier.findUnique({ where: { id } })
    if (!row) return null
    await tx.auditLog.create({
      data: {
        entity: "supplier",
        entityId: String(id),
        action: "update",
        actorId: actor.id,
        actorName: actor.name || actor.username,
        before: JSON.stringify(before),
        after: JSON.stringify(snapshot(row)),
      },
    })
    return row
  })

  if (!updated) {
    // 极少数竞态：读与写之间被人抢先，按冲突返回最新值。
    const latest = await prisma.supplier.findUnique({ where: { id } })
    return NextResponse.json(
      {
        ok: false,
        conflict: true,
        error: "该供应商已被其他人修改，已刷新最新数据，请重试",
        supplier: latest ? shape(latest) : null,
      },
      { status: 409, headers: NO_STORE }
    )
  }

  return NextResponse.json(
    { ok: true, supplier: shape(updated) },
    { headers: NO_STORE }
  )
}

/**
 * 删除供应商档案（管理员 + 写开关）。
 *
 * 只允许删除没有资质证件、没有考察记录的目录项（如自动补入的近三年开票抬头空壳）。
 * 有关联记录时 409 拒绝并说明原因，不做连带删除；发票 purchase_invoice 独立存储不受影响，
 * 删除后这些发票只是回到未关联状态。同事务清掉别名绑定并写审计。
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  if (!writesEnabled()) {
    return NextResponse.json(
      {
        ok: false,
        error: "供应商删除功能尚未开启（需设置 ALLOW_SUPPLIER_WRITES=1）",
      },
      { status: 503, headers: NO_STORE }
    )
  }

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json(
      { ok: false, error: "供应商 id 不合法" },
      { status: 400, headers: NO_STORE }
    )
  }

  const existing = await prisma.supplier.findUnique({ where: { id } })
  if (!existing) {
    return NextResponse.json(
      { ok: false, error: "供应商不存在" },
      { status: 404, headers: NO_STORE }
    )
  }

  const actor = await getSessionUser(
    tokenFromCookie(request.headers.get("cookie"))
  )
  if (!actor) {
    return NextResponse.json(
      { ok: false, error: "未登录" },
      { status: 401, headers: NO_STORE }
    )
  }

  const [docCount, visitCount] = await Promise.all([
    prisma.supplierDoc.count({ where: { supplierId: id } }),
    prisma.supplierVisit.count({ where: { supplier: existing.name } }),
  ])
  if (docCount > 0 || visitCount > 0) {
    const parts = [
      docCount > 0 ? `${docCount} 张资质` : null,
      visitCount > 0 ? `${visitCount} 份考察报告` : null,
    ].filter(Boolean)
    return NextResponse.json(
      {
        ok: false,
        error: `该供应商关联 ${parts.join("、")}，不能删除；请先处理这些记录`,
      },
      { status: 409, headers: NO_STORE }
    )
  }

  const before = snapshot(existing)
  await prisma.$transaction(async (tx) => {
    await tx.supplierAlias.deleteMany({ where: { supplierId: id } })
    await tx.auditLog.create({
      data: {
        entity: "supplier",
        entityId: String(id),
        action: "delete",
        actorId: actor.id,
        actorName: actor.name || actor.username,
        before: JSON.stringify(before),
        after: JSON.stringify({}),
      },
    })
    await tx.supplier.delete({ where: { id } })
  })

  return NextResponse.json({ ok: true }, { headers: NO_STORE })
}
