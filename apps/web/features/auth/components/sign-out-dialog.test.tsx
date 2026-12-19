import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { NavUser } from "@/components/app-shell/nav-user"
import { SidebarProvider } from "@/components/ui/sidebar"

import { leaveForSignIn, signOut } from "../lib/auth-service"

// jsdom cannot load a page, so the full load to the sign-in page is a spy.
vi.mock("../lib/auth-service", () => ({
  signOut: vi.fn(async () => {}),
  leaveForSignIn: vi.fn(),
}))

// Sign Out from the account menu, as the shell mounts it.
async function openSignOut() {
  const user = userEvent.setup()
  render(
    <SidebarProvider>
      <NavUser />
    </SidebarProvider>
  )
  await user.click(screen.getByRole("button", { name: "Open user menu" }))
  await user.click(await screen.findByRole("menuitem", { name: /退出登录/ }))
  await screen.findByRole("alertdialog", { name: "Sign out?" })
  return user
}

describe("Sign Out in the account menu", () => {
  beforeEach(() => {
    vi.mocked(signOut).mockClear()
    vi.mocked(leaveForSignIn).mockClear()
  })

  it("asks first", async () => {
    await openSignOut()

    expect(
      screen.getByText(
        "You will need to sign in again to reach your workspaces."
      )
    ).toBeInTheDocument()
    expect(signOut).not.toHaveBeenCalled()
  })

  it("draws its icon as the Dashboard's raised tile, at the media's size", async () => {
    await openSignOut()

    const media = screen
      .getByRole("alertdialog")
      .querySelector("[data-slot=alert-dialog-media]")
    // The KPI panels' tile: a background-coloured border, its shadow and
    // an accent glyph on the media's own muted fill.
    expect(media).toHaveClass(
      "bg-muted",
      "border-2",
      "border-background",
      "dark:border",
      "shadow-[0_1px_3px_0_rgba(0,0,0,0.14)]",
      "[&_svg]:text-accent-foreground"
    )
    // The media's 32px, not the Dashboard tile's 36px.
    expect(media).toHaveClass("size-8")
    expect(media).not.toHaveClass("size-9")
  })

  it("draws both buttons at the default size", async () => {
    await openSignOut()

    // `size="default"` is the button's h-7, 28px in Mira.
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveClass("h-7")
    expect(screen.getByRole("button", { name: "Sign out" })).toHaveClass("h-7")
  })

  it("stays signed in on Cancel", async () => {
    const user = await openSignOut()

    await user.click(screen.getByRole("button", { name: "Cancel" }))

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    )
    expect(signOut).not.toHaveBeenCalled()
    expect(leaveForSignIn).not.toHaveBeenCalled()
  })

  it("signs out and leaves for the sign-in page", async () => {
    const user = await openSignOut()

    await user.click(screen.getByRole("button", { name: "Sign out" }))

    await waitFor(() => expect(leaveForSignIn).toHaveBeenCalledOnce())
    expect(signOut).toHaveBeenCalledOnce()
  })
})
