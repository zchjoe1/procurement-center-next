import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { createFilterQuery, createFilterRule } from "./filters-query"
import { Filters } from "./filters"

const fields = [
  {
    id: "month",
    label: "会计期间",
    type: "select" as const,
    options: [{ value: "2026-12", label: "2026-12" }],
  },
]
const query = createFilterQuery([
  createFilterRule({ id: "month", path: ["month"], operator: "is", value: "2026-12" }),
])

function segmentsOf(container: HTMLElement) {
  const chip = container.querySelector('[data-slot="filter-chip"]')
  expect(chip).not.toBeNull()
  return Array.from(chip!.children).slice(0, 3) as HTMLElement[]
}

describe("Filters compactChips", () => {
  it("hides field and operator on small screens and keeps the value", () => {
    const { container } = render(
      <Filters fields={fields} query={query} compactChips />
    )
    const segments = segmentsOf(container)
    expect(segments).toHaveLength(3)
    expect(segments[0].className).toContain("hidden sm:flex")
    expect(segments[1].className).toContain("hidden sm:flex")
    expect(segments[2].className).toContain("max-sm:rounded-l-md!")
    expect(segments[2].textContent).toContain("2026-12")
  })

  it("keeps all segments by default", () => {
    const { container } = render(<Filters fields={fields} query={query} />)
    const segments = segmentsOf(container)
    expect(segments).toHaveLength(3)
    expect(segments[0].className).not.toContain("hidden")
    expect(segments[1].className).not.toContain("hidden")
  })
})
