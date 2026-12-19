import { render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { RouteActions } from "./route-actions"

let pathname = "/"

vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
}))

afterEach(() => {
  pathname = "/"
})

describe("RouteActions", () => {
  it("renders its actions on its own route", () => {
    render(
      <RouteActions href="/">
        <button type="button">Export</button>
      </RouteActions>
    )

    expect(screen.getByRole("button", { name: "Export" })).toBeInTheDocument()
  })

  // A parallel route slot keeps its last page through client navigation.
  it("renders nothing once the route has moved on", () => {
    pathname = "/analysis/procurement"
    render(
      <RouteActions href="/">
        <button type="button">Export</button>
      </RouteActions>
    )

    expect(
      screen.queryByRole("button", { name: "Export" })
    ).not.toBeInTheDocument()
  })
})
