import { describe, expect, it } from "vitest"

import { resolveProvince } from "./supplier-geo"

describe("resolveProvince", () => {
  it("路名里的省名不劫持省份：甘肃省金昌市金川区北京路 → 甘肃", () => {
    expect(resolveProvince("甘肃省金昌市金川区北京路10号")).toEqual({
      prov: "甘肃",
      how: "explicit",
    })
    expect(resolveProvince("甘肃省金昌市金川区北京路")).toEqual({
      prov: "甘肃",
      how: "explicit",
    })
    // 只写「金川区」时按地名（金川 → 甘肃）判省，不是靠北京路误判
    expect(resolveProvince("金川区北京路10号")).toEqual({ prov: "甘肃", how: "city" })
  })

  it("地址开头或带行政区后缀的省名判 explicit", () => {
    expect(resolveProvince("北京市朝阳区建国路")).toEqual({ prov: "北京", how: "explicit" })
    expect(resolveProvince("上海市松江区闵塔路579弄20号")).toEqual({
      prov: "上海",
      how: "explicit",
    })
    expect(resolveProvince("广西壮族自治区南宁市")).toEqual({ prov: "广西", how: "explicit" })
    expect(resolveProvince("新疆维吾尔自治区乌鲁木齐市")).toEqual({
      prov: "新疆",
      how: "explicit",
    })
    expect(resolveProvince("内蒙古自治区呼和浩特市")).toEqual({
      prov: "内蒙古",
      how: "explicit",
    })
    expect(resolveProvince("香港特别行政区")).toEqual({ prov: "香港", how: "explicit" })
    // 省名在括号里：中国（辽宁）自由贸易试验区
    expect(resolveProvince("中国（辽宁）自由贸易试验区大连经济技术开发区")).toEqual({
      prov: "辽宁",
      how: "explicit",
    })
  })

  it("无省名时按地名判省，判不出不猜", () => {
    expect(resolveProvince("成都市高新区天府二街138号")).toEqual({
      prov: "四川",
      how: "city",
    })
    expect(resolveProvince("")).toEqual({ prov: null, how: "empty" })
    expect(resolveProvince(null)).toEqual({ prov: null, how: "empty" })
    expect(resolveProvince("某某园区3号楼")).toEqual({ prov: null, how: "unknown" })
  })
})
