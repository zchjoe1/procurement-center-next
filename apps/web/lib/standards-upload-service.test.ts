import { afterAll, describe, expect, it } from "vitest"

import { prisma } from "./db"
import { REVIEW_NOTE } from "./std-extract"
import { uploadStandard } from "./standards-upload-service"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
const oldNo = `Q/TEST-UP ${suffix}-2020`
const newNo = `Q/TEST-UP ${suffix}-2025B`
const materialName = `替换测试物料_${suffix}`
const otherName = `补充测试物料_${suffix}`
const deadName = `作废测试物料_${suffix}`
const catName = `分类测试物料_${suffix}`
const actor = { id: 1, name: "上传测试员" }

function form(fields: Record<string, string>) {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.append(k, v)
  return fd
}

afterAll(async () => {
  await prisma.materialStandard.deleteMany({
    where: { materialName: { in: [materialName, otherName, deadName, catName] } },
  })
  await prisma.auditLog.deleteMany({
    where: { actorName: actor.name },
  })
})

describe("uploadStandard 版本替换 + 独立建档 + 审计", () => {
  it("replaces 命中的旧版作废后，新版独立建档而不是被并回作废旧版", async () => {
    const old = await prisma.materialStandard.create({
      data: {
        standardNo: oldNo,
        materialName,
        category: "焊条",
        subcategory: "矿石",
        status: "active",
        chemComposition: "SiO2 ≥ 90",
        particleSize: "≤ 5mm",
        updatedAt: "2020-01-01",
      },
    })

    const reply = await uploadStandard(
      form({
        material_name: materialName,
        standard_no: newNo,
        grade: "G-2025B",
        effective_date: "2025-12-01",
        replaces: oldNo,
        force_replace: String(old.id),
        chem_composition: "SiO2 ≥ 98\nCaO ≥ 0.5",
        particle_size: "≤ 3mm",
      }),
      actor
    )

    expect(reply.body).toMatchObject({ ok: true, created: true, needReview: false })
    const created = await prisma.materialStandard.findUnique({
      where: { id: Number(reply.body.id) },
    })
    expect(created?.standardNo).toBe(newNo)
    expect(created?.status).toBe("active")
    expect(created?.replaces).toBe(oldNo)
    expect(created?.grade).toBe("G-2025B")
    expect(created?.effectiveDate).toBe("2025-12-01")

    const after = await prisma.materialStandard.findUnique({ where: { id: old.id } })
    expect(after?.status).toBe("superseded")
    expect(after?.chemComposition).toBe("SiO2 ≥ 90")
    expect(after?.remark).not.toContain(newNo)

    const audit = await prisma.auditLog.findFirst({
      where: { entity: "standard", entityId: String(created?.id), action: "replace" },
    })
    expect(audit?.actorName).toBe(actor.name)
  })

  it("生效中的同名物料不同号也独立建档，不再往旧表追加破坏结构", async () => {
    const keeper = await prisma.materialStandard.create({
      data: {
        standardNo: `Q/TEST-SUP ${suffix}-2024`,
        materialName: otherName,
        category: "焊条",
        subcategory: "矿石",
        status: "active",
        chemComposition: "表1%\nSiO2\n≥90",
      },
    })
    const reply = await uploadStandard(
      form({
        material_name: otherName,
        standard_no: `Q/TEST-SUP ${suffix}-补充`,
        chem_composition: "表1%\nSiO2\n≥90\nMgO\n≥1",
      }),
      actor
    )
    expect(reply.body).toMatchObject({ ok: true, created: true })
    expect(reply.body.id).not.toBe(keeper.id)
    const after = await prisma.materialStandard.findUnique({ where: { id: keeper.id } })
    expect(after?.chemComposition).toBe("表1%\nSiO2\n≥90")
    expect(after?.status).toBe("active")
  })

  it("已废止的同名物料不接收补充，落到新建", async () => {
    const dead = await prisma.materialStandard.create({
      data: {
        standardNo: `Q/TEST-DEAD ${suffix}-2010`,
        materialName: deadName,
        category: "焊条",
        subcategory: "矿石",
        status: "superseded",
        chemComposition: "SiO2 ≥ 50",
      },
    })
    const reply = await uploadStandard(
      form({
        material_name: deadName,
        standard_no: `Q/TEST-DEAD ${suffix}-2025`,
        chem_composition: "SiO2 ≥ 99",
      }),
      actor
    )
    expect(reply.body).toMatchObject({ ok: true, created: true })
    const afterDead = await prisma.materialStandard.findUnique({ where: { id: dead.id } })
    expect(afterDead?.chemComposition).toBe("SiO2 ≥ 50")
  })

  it("确认覆盖已废止标准后恢复 active，并写 update 审计", async () => {
    const row = await prisma.materialStandard.create({
      data: {
        standardNo: `Q/TEST-FORCE ${suffix}`,
        materialName: deadName,
        category: "焊条",
        status: "superseded",
        effectiveDate: "2020-01-01",
      },
    })
    const reply = await uploadStandard(
      form({
        material_name: deadName,
        standard_no: row.standardNo,
        effective_date: "2025-01-01",
        force: "1",
      }),
      actor
    )
    expect(reply.body).toMatchObject({ ok: true, updated: true, id: row.id })
    const after = await prisma.materialStandard.findUnique({ where: { id: row.id } })
    expect(after?.status).toBe("active")
    expect(after?.effectiveDate).toBe("2025-01-01")
    const audit = await prisma.auditLog.findFirst({
      where: { entity: "standard", entityId: String(row.id), action: "update" },
    })
    expect(audit?.actorName).toBe(actor.name)
  })

  it("标准号冲突未确认时不落原件、不建 standard_doc", async () => {
    const existing = await prisma.materialStandard.create({
      data: {
        standardNo: `Q/TEST-CONFLICT ${suffix}`,
        materialName: deadName,
        category: "焊条",
        status: "active",
      },
    })
    const before = await prisma.standardDoc.count()
    const fd = new FormData()
    fd.append("material_name", deadName)
    fd.append("standard_no", existing.standardNo)
    fd.append("file", new File([`%PDF-conflict-${suffix}`], "conflict.pdf", { type: "application/pdf" }))
    const reply = await uploadStandard(fd, actor)
    expect(reply.body.conflict).toBe(true)
    expect(await prisma.standardDoc.count()).toBe(before)
  })

  it("? 不确定数值触发 needReview，并在备注里留下复核标记", async () => {
    const reply = await uploadStandard(
      form({
        material_name: deadName,
        standard_no: `Q/TEST-REVIEW ${suffix}`,
        chem_composition: "表1%\nCaCO3\n?≥96.0",
        remark: REVIEW_NOTE,
      }),
      actor
    )
    expect(reply.body.needReview).toBe(true)
    const after = await prisma.materialStandard.findUnique({
      where: { id: Number(reply.body.id) },
    })
    expect(after?.remark).toContain(REVIEW_NOTE)
  })

  it("表单/识别结果误报 category=药芯焊丝时，服务端按原文重算为焊条", async () => {
    const reply = await uploadStandard(
      form({
        material_name: catName,
        standard_no: `Q/TEST-CAT ${suffix}`,
        category: "药芯焊丝",
        applicable_scope: "本标准适用于焊丝盘条酸洗、化学镀铜生产。",
      }),
      actor
    )
    expect(reply.body.ok).toBe(true)
    const after = await prisma.materialStandard.findUnique({
      where: { id: Number(reply.body.id) },
    })
    expect(after?.category).toBe("焊条")
  })
})
