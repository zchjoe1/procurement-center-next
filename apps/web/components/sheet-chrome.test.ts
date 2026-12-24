import { readFileSync } from "node:fs"
import path from "node:path"

import { SHEET_SHELL } from "./sheet-chrome"

/** Vitest runs from apps/web. */
const read = (rel: string) =>
  readFileSync(path.resolve(process.cwd(), rel), "utf8")

describe("floating sheet iPhone PWA safe area", () => {
  it("sizes the sheet from top + bottom instead of 100vh arithmetic", () => {
    expect(SHEET_SHELL).toContain("data-[side=right]:!h-auto")
    expect(SHEET_SHELL).toContain(
      "data-[side=right]:bottom-[calc(1rem+var(--sheet-safe-bottom))]"
    )
    expect(SHEET_SHELL).not.toContain("100vh-2rem")
  })

  it("applies the same rule to all three floating sheets", () => {
    for (const rel of [
      "components/sheet-chrome.ts",
      "components/blocks/solution-users-1/components/member-detail-sheet.tsx",
      "features/transactions/components/supplier-event-sheet.tsx",
    ]) {
      const src = read(rel)
      expect(src, rel).toContain("bottom-[calc(1rem+var(--sheet-safe-bottom))]")
      expect(src, rel).toContain("data-[side=right]:!h-auto")
      expect(src, rel).not.toContain("100vh-2rem")
    }
  })

  it("floors the bottom inset at 34px in standalone PWA mode", () => {
    const css = read("app/globals.css")
    expect(css).toContain("--sheet-safe-bottom: env(safe-area-inset-bottom)")
    expect(css).toMatch(
      /@media \(display-mode: standalone\)\s*\{\s*:root\s*\{\s*--sheet-safe-bottom: max\(env\(safe-area-inset-bottom\), 34px\)/
    )
  })
})
