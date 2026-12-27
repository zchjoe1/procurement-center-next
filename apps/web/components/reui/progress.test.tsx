import { createRef } from "react"
import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Progress } from "./progress"

describe("Progress (ReUI)", () => {
  it("renders a ReUI progress primitive with data-slot and value scaleX", () => {
    const ref = createRef<HTMLDivElement>()
    const { container } = render(
      <Progress ref={ref} value={40} data-slot="top-progress-bar" />
    )

    const bar = container.querySelector('[data-slot="top-progress-bar"]')
    expect(bar).not.toBeNull()
    expect(bar).toHaveAttribute("data-variant", "default")
    expect(bar).toHaveAttribute("role", "progressbar")
    expect(bar).toHaveAttribute("aria-valuenow", "40")
    expect(bar?.getAttribute("style")).toContain("scaleX(0.4)")
    expect(ref.current).toBe(bar)
  })

  it("forwards caller style and supports the top-bar variant", () => {
    const { container } = render(
      <Progress
        variant="top-bar"
        aria-hidden="true"
        data-slot="top-progress-bar"
        style={{ transform: "scaleX(0.75)", transition: "transform 0ms linear" }}
      />
    )

    const bar = container.querySelector('[data-slot="top-progress-bar"]')
    expect(bar).toHaveAttribute("data-variant", "top-bar")
    expect(bar?.getAttribute("style")).toContain("scaleX(0.75)")
    expect(bar?.getAttribute("style")).toContain("transform 0ms linear")
  })
})
