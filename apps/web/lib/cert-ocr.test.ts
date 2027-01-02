import { describe, expect, it } from "vitest"

import { fieldsFromAnswer, parseCertJSON } from "./cert-ocr"

describe("资质 OCR 字段解析（mock 模型返回）", () => {
  it("从 JSON 数组提取证照字段，日期归一化为 YYYY-MM-DD", () => {
    const answer =
      '[{"supplier":"山西建元工贸有限公司","type":"营业执照","name":"营业执照","issued":"2023/6/1","expiry":"2027年06月01日","note":"长期"}]'
    const fields = fieldsFromAnswer(answer)
    expect(fields).toHaveLength(1)
    expect(fields[0]).toMatchObject({
      supplier: "山西建元工贸有限公司",
      type: "营业执照",
      name: "营业执照",
      issuedDate: "2023-06-01",
      expiryDate: "2027-06-01",
      docKind: "cert",
    })
  })

  it("容忍 markdown 代码块包裹与前后废话", () => {
    const answer =
      '好的，识别结果如下：\n```json\n[{"supplier":"华瑞五金","type":"ISO9001","name":"质量管理体系认证证书","issued":"2024-03-01","expiry":"2026-08-15"}]\n```\n以上。'
    const fields = fieldsFromAnswer(answer)
    expect(fields[0].supplier).toBe("华瑞五金")
    expect(fields[0].expiryDate).toBe("2026-08-15")
  })

  it("单对象（非数组）也能解析", () => {
    const answer = '{"supplier":"中晟电子","type":"安全生产许可证","name":"安全生产许可证"}'
    const fields = fieldsFromAnswer(answer)
    expect(fields[0].supplier).toBe("中晟电子")
  })

  it("过程资料类（考察报告/调查表）识别为 survey，清空日期与备注", () => {
    const answer =
      '[{"supplier":"恒丰包装","type":"考察报告","name":"恒丰包装现场考察报告","issued":"2024-01-01","expiry":"2026-01-01","note":"内容摘要"}]'
    const fields = fieldsFromAnswer(answer)
    expect(fields[0].docKind).toBe("survey")
    expect(fields[0].issuedDate).toBe("")
    expect(fields[0].expiryDate).toBe("")
    expect(fields[0].note).toBe("")
  })

  it("自查报告 / 防造假承诺书归为 survey，清空日期与备注", () => {
    for (const answer of [
      '[{"supplier":"湖北金泰焊材实业有限公司","type":"自查报告","name":"关于防造假和防错混的自查报告","issued":"2025-07-09","expiry":"","note":""}]',
      '[{"supplier":"湖北金泰焊材实业有限公司","type":"防造假承诺书","name":"防造假承诺书","issued":"2025-07-09","expiry":"","note":"承诺"}]',
    ]) {
      const fields = fieldsFromAnswer(answer)
      expect(fields[0].docKind).toBe("survey")
      expect(fields[0].issuedDate).toBe("")
      expect(fields[0].expiryDate).toBe("")
      expect(fields[0].note).toBe("")
    }
  })

  it("供方风险识别、分析及应对措施表归为 survey，清空日期与备注", () => {
    const answer =
      '[{"supplier":"锦州特冶新材料有限公司","type":"供方风险识别、分析及应对措施表","name":"供方风险识别、分析及应对措施表","issued":"2025-01-01","expiry":"2027-01-01","note":"风险清单"}]'
    const fields = fieldsFromAnswer(answer)
    expect(fields[0].docKind).toBe("survey")
    expect(fields[0].issuedDate).toBe("")
    expect(fields[0].expiryDate).toBe("")
    expect(fields[0].note).toBe("")
  })

  it("无有效 JSON 返回空数组", () => {
    expect(fieldsFromAnswer("模型拒绝回答")).toEqual([])
    expect(parseCertJSON("not json")).toBeNull()
  })

  it("缺字段时留空字符串，不报错", () => {
    const fields = fieldsFromAnswer('[{"supplier":"某供应商"}]')
    expect(fields[0]).toMatchObject({
      supplier: "某供应商",
      type: "",
      name: "",
      issuedDate: "",
      expiryDate: "",
      note: "",
      docKind: "cert",
    })
  })
})
