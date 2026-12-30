import { afterEach, describe, expect, it } from "vitest"

import {
  ALLOWED_DOC_EXT,
  docWritesEnabled,
  normalizeCertName,
  normalizeCertType,
  resolveStoredDoc,
  safeDocName,
  safeDocPath,
} from "./supplier-doc-write"

describe("资质文件写开关", () => {
  const original = process.env.ALLOW_SUPPLIER_DOC_WRITES
  afterEach(() => {
    if (original === undefined) delete process.env.ALLOW_SUPPLIER_DOC_WRITES
    else process.env.ALLOW_SUPPLIER_DOC_WRITES = original
  })
  it("未设置 / 非真值即关", () => {
    delete process.env.ALLOW_SUPPLIER_DOC_WRITES
    expect(docWritesEnabled()).toBe(false)
    process.env.ALLOW_SUPPLIER_DOC_WRITES = "no"
    expect(docWritesEnabled()).toBe(false)
  })
  it("1/true/yes/on（大小写不限）为开", () => {
    for (const v of ["1", "TRUE", "yes", "On"]) {
      process.env.ALLOW_SUPPLIER_DOC_WRITES = v
      expect(docWritesEnabled()).toBe(true)
    }
  })
})

describe("文件名清洗与路径围栏", () => {
  it("去掉路径分隔符与非法字符（结果不含 / 或 \\，不以点开头）", () => {
    const cleaned = safeDocName("../../etc/passwd", "cert")
    expect(cleaned).not.toMatch(/[\\/]/)
    expect(cleaned.startsWith(".")).toBe(false)
  })
  it("合法供应商/证书名生成 suppliers 下的相对路径", () => {
    const r = safeDocPath("山西建元工贸有限公司", "营业执照", ".pdf")
    expect(r).not.toBeNull()
    expect(r!.rel).toBe("suppliers/山西建元工贸有限公司/营业执照.pdf")
    expect(r!.abs).toContain("suppliers")
  })
  it("拒绝不支持的扩展名", () => {
    expect(safeDocPath("某公司", "证书", ".exe")).toBeNull()
    expect(ALLOWED_DOC_EXT.has(".pdf")).toBe(true)
  })
  it("绝对路径与 .. 段无法越界删文件", () => {
    expect(resolveStoredDoc("/etc/passwd")).toBeNull()
    expect(resolveStoredDoc("suppliers/../../etc/passwd")).toBeNull()
    expect(resolveStoredDoc("")).toBeNull()
    expect(resolveStoredDoc("suppliers/某公司/营业执照.pdf")).toContain("suppliers")
  })
})

describe("证件类型归一（替换匹配键）", () => {
  it("简称大小写/空格与中文全称归到同一键", () => {
    expect(normalizeCertType("ISO 9001")).toBe("ISO9001")
    expect(normalizeCertType("质量管理体系认证证书")).toBe("ISO9001")
    expect(normalizeCertType("iso45001")).toBe("ISO45001")
    expect(normalizeCertType("职业健康安全管理体系认证证书")).toBe("ISO45001")
    expect(normalizeCertType("危险化学品经营许可证")).toBe("危化品经营许可证")
    expect(normalizeCertType("营业执照")).toBe("营业执照")
  })
})

describe("证件名称归一（列表展示与归档文件名统一）", () => {
  it("三体系长标题 / OCR 原件标题收敛到规范中文名", () => {
    expect(
      normalizeCertName("ISO9001", "CERTIFICATE（ISO 9001:2015 质量管理体系认证证书）")
    ).toBe("质量管理体系认证证书")
    expect(normalizeCertName("ISO 14001", "环境管理体系认证证书 EMS 83746")).toBe(
      "环境管理体系认证证书"
    )
    expect(normalizeCertName("ISO45001", "OHS 83733")).toBe(
      "职业健康安全管理体系认证证书"
    )
  })
  it("type 写成完整标题、name 为空也能识别标准类型", () => {
    expect(normalizeCertName("CERTIFICATE（ISO 9001:2015 质量管理体系认证证书）", "")).toBe(
      "质量管理体系认证证书"
    )
  })
  it("营业执照与危化品经营许可证归到统一叫法", () => {
    expect(normalizeCertName("营业执照", "营业执照副本")).toBe("营业执照")
    expect(normalizeCertName("危险化学品经营许可证", "危化品经营许可证（2026）")).toBe(
      "危化品经营许可证"
    )
  })
  it("非标准类型保留原始标题，name 为空回退 type", () => {
    expect(normalizeCertName("安全生产许可证", "安全生产许可证（建筑施工）")).toBe(
      "安全生产许可证（建筑施工）"
    )
    expect(normalizeCertName("安全生产许可证", "")).toBe("安全生产许可证")
  })
  it("归一化后的名称直接产出整齐的归档文件名", () => {
    const name = normalizeCertName("ISO9001", "CERTIFICATE（ISO 9001:2015 质量管理体系认证证书）")
    expect(safeDocPath("宝山钢铁股份有限公司", name, ".pdf")?.rel).toBe(
      "suppliers/宝山钢铁股份有限公司/质量管理体系认证证书.pdf"
    )
  })
})
