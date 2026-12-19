import { readFileSync } from "node:fs"
import path from "node:path"

import { isSidebarOpen, SIDEBAR_STATE_COOKIE } from "./sidebar-state"

describe("sidebar state cookie", () => {
  it("is the cookie the Sidebar primitive writes", () => {
    // Vitest runs from the repo root.
    const primitive = readFileSync(
      path.resolve(process.cwd(), "components/ui/sidebar.tsx"),
      "utf8"
    )
    const written = primitive.match(/SIDEBAR_COOKIE_NAME = "([^"]+)"/)?.[1]
    expect(written).toBe(SIDEBAR_STATE_COOKIE)
  })

  it("keeps the sidebar collapsed only when the cookie says false", () => {
    expect(isSidebarOpen("false")).toBe(false)
    expect(isSidebarOpen("true")).toBe(true)
  })

  it("opens the sidebar on a first visit or an unreadable value", () => {
    expect(isSidebarOpen(undefined)).toBe(true)
    expect(isSidebarOpen("")).toBe(true)
    expect(isSidebarOpen("collapsed")).toBe(true)
  })
})
