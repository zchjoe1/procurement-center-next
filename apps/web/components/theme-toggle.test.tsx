import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { ThemeProvider } from "@/components/theme-provider"
import { ThemeToggle } from "@/components/theme-toggle"

/**
 * The base ships one test, and this is it: proof that the theme wiring works
 * end to end, provider through toggle through the class on <html> that every
 * ReUI token block keys off. If this passes, dark mode works; if a template
 * breaks it, the suite says so before a reviewer has to notice by eye.
 */

// Unlike the app, the test passes `scriptProps`: without it React 19.3 logs a
// console error for next-themes' inline script in every run.
function renderToggle() {
  return render(
    <ThemeProvider scriptProps={{ type: "text/plain" }}>
      <ThemeToggle />
    </ThemeProvider>
  )
}

describe("ThemeToggle", () => {
  it("offers light, dark and system, and starts on system", async () => {
    renderToggle()

    const options = await screen.findAllByRole("radio")
    expect(options.map((option) => option.getAttribute("aria-label"))).toEqual([
      "Light",
      "Dark",
      "System",
    ])

    expect(screen.getByRole("radio", { name: "System" })).toBeChecked()
  })

  it("puts the dark class on <html> when dark is chosen", async () => {
    const user = userEvent.setup()
    renderToggle()

    await user.click(await screen.findByRole("radio", { name: "Dark" }))

    expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked()
    expect(document.documentElement).toHaveClass("dark")
  })

  it("removes the dark class again when light is chosen", async () => {
    const user = userEvent.setup()
    renderToggle()

    await user.click(await screen.findByRole("radio", { name: "Dark" }))
    await user.click(screen.getByRole("radio", { name: "Light" }))

    expect(screen.getByRole("radio", { name: "Light" })).toBeChecked()
    expect(document.documentElement).not.toHaveClass("dark")
  })
})
