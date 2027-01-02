import { describe, expect, it } from "vitest"

import { designatedLabelOf } from "./supplier-designation"

describe("designatedLabelOf", () => {
  it("定点唯一口径取 status，不看第二字段 designated", () => {
    expect(designatedLabelOf("已定点")).toBe("定点")
    expect(designatedLabelOf("非定点")).toBe("非定点")
    expect(designatedLabelOf("")).toBe("非定点")
  })
})
