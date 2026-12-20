import { describe, expect, it } from "vitest"

import { planViewportChange } from "./supply-star-viewport"

describe("供应星图视口策略", () => {
  it("只有初始载入、收起全部与手动适配全览会 fit", () => {
    expect(planViewportChange("initial")).toEqual({ kind: "fit" })
    expect(planViewportChange("collapse-all")).toEqual({ kind: "fit" })
    expect(planViewportChange("fit-all")).toEqual({ kind: "fit" })
  })

  it("展开、收起、切周期与无变化都不动视口", () => {
    expect(planViewportChange("expand")).toEqual({ kind: "none" })
    expect(planViewportChange("collapse")).toEqual({ kind: "none" })
    expect(planViewportChange("period")).toEqual({ kind: "none" })
    expect(planViewportChange("none")).toEqual({ kind: "none" })
  })
})
