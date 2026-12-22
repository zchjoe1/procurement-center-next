import { describe, expect, it } from "vitest"

import {
  infoCellValue,
  infoValueText,
  isBlankInfoValue,
  toInfoGridRows,
} from "./info-grid-model"

describe("信息表模型", () => {
  it("稳定行 id 并保留 label/value 与提示", () => {
    const rows = toInfoGridRows([
      {
        label: "机械性能",
        value: "抗拉 ≥ 500",
        labelHint: "字段说明",
        valueHint: "值说明",
      },
      { label: "备注", value: null },
    ])
    expect(rows.map((row) => row.id)).toEqual(["info-0", "info-1"])
    expect(rows[0]).toMatchObject({
      label: "机械性能",
      value: "抗拉 ≥ 500",
      labelHint: "字段说明",
      valueHint: "值说明",
    })
  })

  it("空值回退破折号，0 和非空 ReactNode 保留", () => {
    expect(isBlankInfoValue(null)).toBe(true)
    expect(isBlankInfoValue(undefined)).toBe(true)
    expect(isBlankInfoValue("")).toBe(true)
    expect(isBlankInfoValue(0)).toBe(false)
    expect(infoCellValue("")).toBe("—")
    expect(infoCellValue(0)).toBe(0)
    expect(infoCellValue("已登记")).toBe("已登记")
  })

  it("ReactNode 内容排序文本覆盖字符串、数字、数组和元素 children", () => {
    expect(infoValueText("未登记")).toBe("未登记")
    expect(infoValueText(100)).toBe("100")
    expect(infoValueText(null)).toBe("")
    expect(
      infoValueText(
        <span className="flex flex-col gap-1">
          <span>吸附水：≤0.10%</span>
          <span>失重：≤0.15%</span>
        </span>
      )
    ).toBe("吸附水：≤0.10% 失重：≤0.15%")
  })
})
