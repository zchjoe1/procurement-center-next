import { describe, expect, it } from "vitest"

import {
  DEFAULT_INPUTS,
  isForecastMonth,
  MONTHS,
  SECTION_BY_ID,
  type SectionId,
} from "./data"
import { createLine, ownerOfSection, type LineValues } from "./inputs"
import { computeStatement } from "./model"

const values = (patch: Partial<LineValues> = {}): LineValues => ({
  label: "Webinar Series",
  section: "marketing",
  ownerId: ownerOfSection("marketing"),
  contra: false,
  forecast: [12, 18, 24],
  confidence: "low",
  ...patch,
})

const sectionLines = (lines: typeof DEFAULT_INPUTS.lines, section: SectionId) =>
  lines.filter((line) => line.section === section)

describe("createLine", () => {
  it("lands the line last in its section, as the form filled it in", () => {
    const { lines } = createLine(DEFAULT_INPUTS, "custom-1", values())

    expect(lines).toHaveLength(DEFAULT_INPUTS.lines.length + 1)
    const line = sectionLines(lines, "marketing").at(-1)!
    expect(line).toMatchObject({
      id: "custom-1",
      label: "Webinar Series",
      ownerId: ownerOfSection("marketing"),
      confidence: "low",
      contra: false,
      custom: true,
      notes: [],
    })
  })

  it("gives it a forecast in the open months and nothing before them", () => {
    const { lines } = createLine(DEFAULT_INPUTS, "custom-1", values())
    const line = lines.find((item) => item.id === "custom-1")!

    expect(line.forecast.filter((value) => value !== null)).toEqual([
      12, 18, 24,
    ])
    for (const [month] of MONTHS.entries()) {
      const open = isForecastMonth(month)
      expect(line.forecast[month] === null, MONTHS[month]).toBe(!open)
      expect(line.actual[month], MONTHS[month]).toBe(open ? null : 0)
      // Added mid year: the budget was approved without it.
      expect(line.budget[month], MONTHS[month]).toBe(0)
      expect(line.prior[month], MONTHS[month]).toBe(0)
    }
  })

  it("moves its section's total and nothing above it", () => {
    const before = computeStatement(DEFAULT_INPUTS)
    const after = computeStatement(
      createLine(DEFAULT_INPUTS, "custom-1", values())
    )
    const outlook = (statement: typeof before, id: SectionId) =>
      statement.sectionById.get(id)!.outlook

    expect(outlook(after, "marketing")).toBe(outlook(before, "marketing") + 54)
    expect(outlook(after, "revenue")).toBe(outlook(before, "revenue"))
    expect(after.marginById.get("gross")!.outlook).toBe(
      before.marginById.get("gross")!.outlook
    )
    expect(after.marginById.get("operating")!.outlook).toBe(
      before.marginById.get("operating")!.outlook - 54
    )
  })

  it("keeps a contra line to revenue", () => {
    const made = (patch: Partial<LineValues>) =>
      createLine(DEFAULT_INPUTS, "custom-1", values(patch)).lines.find(
        (line) => line.id === "custom-1"
      )!

    expect(made({ section: "revenue", contra: true }).contra).toBe(true)
    expect(made({ section: "marketing", contra: true }).contra).toBe(false)
  })
})

describe("ownerOfSection", () => {
  it("names each section's own owner", () => {
    for (const section of SECTION_BY_ID.values()) {
      expect(ownerOfSection(section.id), section.label).toBe(section.ownerId)
    }
  })
})
