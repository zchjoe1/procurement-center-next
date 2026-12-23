import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { IconPlaceholder as DataGridIcon } from "./data-grid-advanced-2/icon-placeholder"
import { IconPlaceholder as ReviewIcon } from "./review-2/icon-placeholder"
import { IconPlaceholder as InventoryIcon } from "./solution-inventory-2/icon-placeholder"

const TARGETS = [
  {
    key: path.normalize("components/blocks/data-grid-advanced-2/icon-placeholder"),
    file: "components/blocks/data-grid-advanced-2/icon-placeholder.tsx",
    Component: DataGridIcon,
  },
  {
    key: path.normalize("components/blocks/review-2/icon-placeholder"),
    file: "components/blocks/review-2/icon-placeholder.tsx",
    Component: ReviewIcon,
  },
  {
    key: path.normalize("components/blocks/solution-inventory-2/icon-placeholder"),
    file: "components/blocks/solution-inventory-2/icon-placeholder.tsx",
    Component: InventoryIcon,
  },
] as const

function walkTsx(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".next" || entry.name === "node_modules") continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walkTsx(full, out)
    else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.includes(".test.")) {
      out.push(full)
    }
  }
  return out
}

describe("blocks IconPlaceholder 按需导入与覆盖率", () => {
  it("禁止使用 import * as ... from lucide-react（防全量图标打入 chunk）", () => {
    for (const target of TARGETS) {
      const source = readFileSync(path.resolve(process.cwd(), target.file), "utf8")
      expect(source, target.file).not.toMatch(/^\s*import\s+\*\s+as\s+\w+\s+from\s+["']lucide-react["']/m)
    }
  })

  it("所有调用方传入的 lucide 图标名都能渲染为 svg（无遗漏回退）", () => {
    const root = process.cwd()
    const files = walkTsx(root)
    const iconsByTarget = new Map<string, Set<string>>(
      TARGETS.map((t) => [t.key, new Set<string>()])
    )

    for (const file of files) {
      const source = readFileSync(file, "utf8")
      const imp = source.match(/from\s+["']([^"']*icon-placeholder)["']/)
      if (!imp) continue
      const spec = imp[1]
      const resolved = spec.startsWith("@/")
        ? path.normalize(spec.slice(2))
        : path.normalize(path.relative(root, path.resolve(path.dirname(file), spec)))
      const bucket = iconsByTarget.get(resolved)
      if (!bucket) continue

      for (const hit of source.matchAll(/<IconPlaceholder[\s\S]*?\/>/g)) {
        const match = hit[0].match(/lucide\s*=\s*"([^"]+)"/)
        expect(match, `动态 lucide 名称需手工检查: ${file}`).not.toBeNull()
        if (match) bucket.add(match[1])
      }
    }

    for (const target of TARGETS) {
      const names = [...(iconsByTarget.get(target.key) ?? [])]
      expect(names.length, target.file).toBeGreaterThan(0)
      for (const name of names) {
        const { container, unmount } = render(<target.Component lucide={name} />)
        expect(container.querySelector("svg"), `${target.file}: ${name}`).not.toBeNull()
        unmount()
      }
    }
  })
})
