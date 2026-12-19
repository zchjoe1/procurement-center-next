import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { Auth } from "./auth"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

const GUARD = "[&:not(:has(>[data-auth-end]))]:invisible"

/** The guard waits for the marker, so the marker must be the group's last
 *  node, and out of the layout: a flex child would take a gap of its own. */
function expectHeldWhole(group: HTMLElement | null | undefined) {
  expect(group?.className).toContain(GUARD)
  expect(group?.lastElementChild).toHaveAttribute("data-auth-end")
  expect(group?.lastElementChild).toHaveAttribute("hidden")
}

// On a slow load the browser paints before a whole group has arrived. A
// group placed by its own size must not show until that size is final.
describe("Auth", () => {
  it("holds the centred block until the card and its footer are in", () => {
    render(<Auth />)

    const card = screen
      .getByText("登录物资采购中心")
      .closest<HTMLElement>("[data-slot=card]")
    const block = card?.parentElement

    expect(block?.firstElementChild).toBe(card)
    expect(block).toContainElement(screen.getByText(/继续即表示/))
    expectHeldWhole(block)
  })

  // 2026-11-17, the standard type pass: the question beside its 12px
  // link was 14px, and the wordmark 15px where the sidebar's is 14.
  it("sets the header at standard sizes", () => {
    render(<Auth />)

    const group = screen.getByText("还没有账号？").parentElement
    expect(group?.className.split(" ")).toContain("text-xs")
    expect(
      screen.getByText("物资采购中心").className.split(" ")
    ).toContain("text-sm")
  })

  // The sidebar's wordmark is 14px semibold; the block's was medium.
  it("sets the wordmark at the sidebar's weight", () => {
    render(<Auth />)

    const wordmark = screen.getByText("物资采购中心").className.split(" ")
    expect(wordmark).toContain("font-semibold")
    expect(wordmark).not.toContain("font-medium")
  })

  it("holds the header's question until its link is in", () => {
    render(<Auth />)

    const link = screen.getByText("立即注册").closest("a")
    const group = link?.parentElement

    expect(group).toContainElement(screen.getByText("还没有账号？"))
    expectHeldWhole(group)
  })
})
