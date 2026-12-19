import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

import {
  findNavEntry,
  getNavItem,
  isActiveHref,
  NAV_GROUPS,
  NAV_ITEMS,
} from "./data"

// Vitest runs from the repo root.
const APP_GROUP = path.resolve(process.cwd(), "app/(app)")

describe("Margin navigation", () => {
  it("has the four sections in order, with every page under its section", () => {
    expect(
      NAV_GROUPS.map((group) => [
        group.label,
        group.items.map((item) => item.title),
      ])
    ).toEqual([
      ["工作台", ["首页"]],
      ["库存", ["产品库存", "材料库存"]],
      ["分析", ["采购分析", "质量分析", "报表中心"]],
      [
        "管理",
        ["供应商管理", "台账管理", "标准知识库", "系统设置", "用户审批"],
      ],
    ])
  })

  it("marks the admin-only pages as admin-only", () => {
    const restricted = NAV_ITEMS.filter((item) => item.adminOnly).map(
      (item) => item.href
    )
    // 用户审批 + 系统设置（整个页面不对普通用户开放）
    expect(restricted).toEqual(["/ledger/controls", "/admin/users"])
  })

  it("describes system settings as channels and scheduler, not permissions", () => {
    expect(getNavItem("/ledger/controls").description).not.toContain("权限")
  })

  it("gives every item its own href", () => {
    const hrefs = NAV_ITEMS.map((item) => item.href)
    expect(new Set(hrefs).size).toBe(hrefs.length)
  })

  it.each(NAV_ITEMS.map((item) => [item.href]))(
    "has a route for %s",
    (href) => {
      expect(existsSync(path.join(APP_GROUP, href, "page.tsx"))).toBe(true)
    }
  )

  it("sends each section's own address to its first page", () => {
    for (const group of NAV_GROUPS.slice(1)) {
      const first = group.items[0].href
      const section = first.split("/")[1]
      const page = readFileSync(
        path.join(APP_GROUP, section, "page.tsx"),
        "utf8"
      )
      expect(page).toContain(`redirect("${first}")`)
    }
  })
})

describe("isActiveHref", () => {
  it("matches Dashboard on / only", () => {
    expect(isActiveHref("/", "/")).toBe(true)
    expect(isActiveHref("/analysis/procurement", "/")).toBe(false)
  })

  it("matches a page and its sub-pages, not a sibling sharing a prefix", () => {
    expect(isActiveHref("/analysis/quality", "/analysis/quality")).toBe(true)
    expect(isActiveHref("/analysis/quality/q3", "/analysis/quality")).toBe(true)
    expect(isActiveHref("/analysis/quality-archive", "/analysis/quality")).toBe(false)
  })
})

describe("findNavEntry", () => {
  it("names the section and page for the breadcrumb", () => {
    const entry = findNavEntry("/inventory/material")
    expect(entry?.group.label).toBe("库存")
    expect(entry?.item.title).toBe("材料库存")
  })

  it("returns null off the nav", () => {
    expect(findNavEntry("/settings")).toBeNull()
  })
})

describe("getNavItem", () => {
  it("throws on an unknown href", () => {
    expect(() => getNavItem("/plan/forecast")).toThrow(/No nav item/)
  })
})
