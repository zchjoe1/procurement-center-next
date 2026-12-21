// @vitest-environment node
import { existsSync } from "node:fs"
import { rm, rmdir } from "node:fs/promises"
import path from "node:path"

import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  invoiceFindFirst: vi.fn(),
  contractFindFirst: vi.fn(),
  attFindMany: vi.fn(),
  attFindUnique: vi.fn(),
  attFindFirst: vi.fn(),
  attCreate: vi.fn(),
  attDelete: vi.fn(),
}))

vi.mock("./db", () => ({
  prisma: {
    ledgerInvoice: { findFirst: mocks.invoiceFindFirst },
    ledgerContract: { findFirst: mocks.contractFindFirst },
    ledgerAttachment: {
      findMany: mocks.attFindMany,
      findUnique: mocks.attFindUnique,
      findFirst: mocks.attFindFirst,
      create: mocks.attCreate,
      delete: mocks.attDelete,
    },
  },
}))

import {
  LEDGER_ATTACH_ROOT,
  attachMonthSegs,
  listLedgerAttachments,
  normAttachKind,
  removeLedgerAttachment,
  resolveLedgerAttachment,
  safeAttachName,
  saveLedgerAttachment,
} from "./ledger-attach"

const PDF = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n", "latin1")

beforeEach(() => {
  mocks.invoiceFindFirst.mockReset()
  mocks.contractFindFirst.mockReset()
  mocks.attFindMany.mockReset()
  mocks.attFindUnique.mockReset()
  mocks.attFindFirst.mockReset()
  mocks.attCreate.mockReset()
  mocks.attDelete.mockReset()
})

describe("纯规则", () => {
  it("kind 归一", () => {
    expect(normAttachKind("invoice")).toBe("invoice")
    expect(normAttachKind("contract")).toBe("contract")
    expect(normAttachKind(undefined)).toBe("contract")
    expect(normAttachKind("evil")).toBe("contract")
  })

  it("月份目录两段，取不到回落 unknown", () => {
    expect(attachMonthSegs("2026-10")).toEqual(["2026", "10"])
    expect(attachMonthSegs("")).toEqual(["unknown"])
    expect(attachMonthSegs("big/../bad")).toEqual(["unknown"])
  })

  it("文件名清洗去掉路径分隔符与非法字符", () => {
    expect(safeAttachName("../合同/扫描*件?.pdf", "原件")).toBe("合同_扫描_件_.pdf")
    expect(safeAttachName("", "原件")).toBe("原件")
    expect(safeAttachName("   ", "原件")).toBe("原件")
  })
})

describe("保存附件", () => {
  it("按月份归档 + 自动命名 供应商_日期_金额元.pdf", async () => {
    mocks.invoiceFindFirst.mockResolvedValue({
      supplierName: "测试供应商",
      billdate: "2026-12-19 10:00:00",
      amountCents: BigInt(1234500),
      month: "2026-12",
    })
    mocks.attFindFirst.mockResolvedValue(null)
    mocks.attCreate.mockImplementation(async ({ data }) => ({ id: 99001, ...data }))

    const r = await saveLedgerAttachment({
      kind: "invoice",
      billcode: "TEST-INV-ATT-1",
      person: "000271",
      filename: "随便名字.pdf",
      buf: PDF,
      contentType: "application/pdf",
      userId: 7,
      userName: "测试员",
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.rel).toBe("ledger/invoices/2026/12/测试供应商_2026-12-19_12345元.pdf")
    expect(r.month).toBe("2026-12")
    expect(mocks.attCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          kind: "invoice",
          billcode: "TEST-INV-ATT-1",
          fileName: "测试供应商_2026-12-19_12345元.pdf",
          ext: ".pdf",
          source: "manual",
          uploaderId: 7,
          uploaderName: "测试员",
        }),
      })
    )

    const abs = path.join(LEDGER_ATTACH_ROOT, r.rel)
    expect(existsSync(abs)).toBe(true)
    // 清理测试文件与空目录
    await rm(abs)
    await rmdir(path.dirname(abs)).catch(() => {})
    await rmdir(path.dirname(path.dirname(abs))).catch(() => {})
    await rmdir(path.dirname(path.dirname(path.dirname(abs)))).catch(() => {})
  })

  it("文件头与扩展名不符即拒（改名 exe 成 pdf）", async () => {
    const r = await saveLedgerAttachment({
      kind: "contract",
      billcode: "ANY",
      person: "000271",
      filename: "伪装.pdf",
      buf: Buffer.from("MZ\x90\x00 not a pdf", "latin1"),
      contentType: "application/pdf",
    })
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.message).toContain("不符")
    expect(mocks.attCreate).not.toHaveBeenCalled()
  })

  it("不支持的扩展名即拒", async () => {
    const r = await saveLedgerAttachment({
      kind: "contract",
      billcode: "ANY",
      person: "000271",
      filename: "木马.exe",
      buf: Buffer.from("MZ"),
    })
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.message).toContain("不支持的文件类型")
  })

  it("同单据同内容幂等去重", async () => {
    mocks.contractFindFirst.mockResolvedValue({
      vendorName: "测试供应商",
      name: "测试合同",
      makedate: "2026-12-19 10:00:00",
      month: "2026-12",
    })
    mocks.attFindFirst.mockResolvedValue({ id: 88 })
    const r = await saveLedgerAttachment({
      kind: "contract",
      billcode: "C1",
      person: "000271",
      filename: "x.pdf",
      buf: PDF,
    })
    expect(r).toMatchObject({ ok: true, dup: true, id: 88 })
    expect(mocks.attCreate).not.toHaveBeenCalled()
  })

  it("单据不是本人经手或未绑工号：不做去重探询，直接拒", async () => {
    mocks.contractFindFirst.mockResolvedValue(null)
    const wrongPerson = await saveLedgerAttachment({
      kind: "contract",
      billcode: "C1",
      person: "000268",
      filename: "x.pdf",
      buf: PDF,
    })
    expect(wrongPerson).toEqual({ ok: false, message: "找不到这条单据" })
    expect(mocks.attFindFirst).not.toHaveBeenCalled()

    mocks.contractFindFirst.mockClear()
    const unbound = await saveLedgerAttachment({
      kind: "contract",
      billcode: "C1",
      person: "   ",
      filename: "x.pdf",
      buf: PDF,
    })
    expect(unbound).toEqual({ ok: false, message: "尚未绑定 NC 工号" })
    expect(mocks.contractFindFirst).not.toHaveBeenCalled()
  })

  it("单据不存在返回失败，不落盘", async () => {
    mocks.contractFindFirst.mockResolvedValue(null)
    mocks.attFindFirst.mockResolvedValue(null)
    const r = await saveLedgerAttachment({
      kind: "contract",
      billcode: "NOPE",
      person: "000271",
      filename: "x.pdf",
      buf: PDF,
    })
    expect(r).toEqual({ ok: false, message: "找不到这条单据" })
  })
})

describe("列表 / 权限 / 路径", () => {
  it("列表附预览与下载 URL、来源与上传人", async () => {
    mocks.attFindMany.mockResolvedValue([
      {
        id: 3,
        fileName: "a.pdf",
        ext: ".pdf",
        size: 100,
        source: "manual",
        mailId: null,
        uploaderName: "张三",
        createdAt: "2026-12-19T01:02:03.000Z",
      },
      {
        id: 4,
        fileName: "b.pdf",
        ext: ".pdf",
        size: 200,
        source: "mail",
        mailId: 12,
        uploaderName: "",
        createdAt: "2026-12-18T01:02:03.000Z",
      },
    ])
    const rows = await listLedgerAttachments("invoice", "B1")
    expect(rows[0]).toMatchObject({
      id: 3,
      url: "/api/ledger/attachments/file?id=3",
      downloadUrl: "/api/ledger/attachments/file?id=3&download=1",
      uploader: "张三",
      source: "manual",
    })
    expect(rows[1]).toMatchObject({ source: "mail", mailId: 12 })
  })

  it("普通用户只能删自己上传的手动附件，管理员可删任意来源", async () => {
    mocks.attFindUnique.mockResolvedValue({
      id: 9,
      source: "manual",
      uploaderId: 5,
      relPath: "ledger/contracts/2026/12/none.pdf",
    })
    const denied = await removeLedgerAttachment(9, { userId: 6 })
    expect(denied).toMatchObject({ ok: false, forbidden: true })
    expect(mocks.attDelete).not.toHaveBeenCalled()

    mocks.attFindUnique.mockResolvedValue({
      id: 10,
      source: "mail",
      uploaderId: null,
      relPath: "ledger/contracts/2026/12/none.pdf",
    })
    const mailDenied = await removeLedgerAttachment(10, { userId: 6 })
    expect(mailDenied).toMatchObject({ ok: false, forbidden: true })

    mocks.attDelete.mockResolvedValue({ id: 10 })
    const adminOk = await removeLedgerAttachment(10, { userId: 1, isAdmin: true })
    expect(adminOk).toEqual({ ok: true, id: 10 })
  })

  it("resolveLedgerAttachment 围栏掉越界路径", async () => {
    mocks.contractFindFirst.mockResolvedValue({
      vendorName: "测试供应商",
      name: "测试合同",
      makedate: "2026-12-01 10:00:00",
      month: "2026-12",
    })
    mocks.attFindUnique.mockResolvedValue({
      id: 1,
      kind: "contract",
      billcode: "C1",
      relPath: "../../etc/passwd",
      fileName: "passwd",
      ext: "",
    })
    expect(await resolveLedgerAttachment(1, "000271")).toBeNull()

    mocks.attFindUnique.mockResolvedValue({
      id: 2,
      kind: "contract",
      billcode: "C1",
      relPath: "ledger/contracts/2026/12/x.pdf",
      fileName: "x.pdf",
      ext: ".pdf",
    })
    const hit = await resolveLedgerAttachment(2, "000271")
    expect(hit).toMatchObject({ id: 2, fileName: "x.pdf", ext: ".pdf", mime: "application/pdf" })
    expect(hit?.abs.startsWith(LEDGER_ATTACH_ROOT + path.sep)).toBe(true)
  })

  it("非本人经手的单据附件不可解析；未绑工号直接拒绝", async () => {
    mocks.attFindUnique.mockResolvedValue({
      id: 3,
      kind: "contract",
      billcode: "C-OTHER",
      relPath: "ledger/contracts/2026/12/x.pdf",
      fileName: "x.pdf",
      ext: ".pdf",
    })
    mocks.contractFindFirst.mockResolvedValue(null)
    expect(await resolveLedgerAttachment(3, "000268")).toBeNull()

    mocks.contractFindFirst.mockClear()
    mocks.attFindUnique.mockClear()
    expect(await resolveLedgerAttachment(3, "")).toBeNull()
    expect(mocks.attFindUnique).not.toHaveBeenCalled()
    expect(mocks.contractFindFirst).not.toHaveBeenCalled()
  })

  it("删除附件时校验单据归属：非本人经手拒绝", async () => {
    mocks.attFindUnique.mockResolvedValue({
      id: 11,
      kind: "invoice",
      billcode: "I-OTHER",
      source: "manual",
      uploaderId: 6,
      relPath: "ledger/invoices/2026/12/none.pdf",
    })
    mocks.invoiceFindFirst.mockResolvedValue(null)
    const denied = await removeLedgerAttachment(11, {
      userId: 6,
      person: "000268",
    })
    expect(denied).toMatchObject({ ok: false, forbidden: true })
    expect(mocks.attDelete).not.toHaveBeenCalled()
  })
})

