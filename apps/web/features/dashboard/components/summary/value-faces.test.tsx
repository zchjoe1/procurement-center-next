import { act, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { PersonAvatar } from "./value-faces"

/**
 * jsdom never loads images, so a photo stays "loading" for the whole test:
 * the slow-photo case. The initials must not be in the first render, which is
 * what the server sends and what flashed before each photo on every load.
 */
describe("PersonAvatar", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("holds the initials back while the photo loads, then shows them", () => {
    vi.useFakeTimers()
    render(
      <PersonAvatar
        person={{ name: "Ines Laurent", avatar: "https://example.com/il.jpg" }}
      />
    )

    expect(screen.queryByText("IL")).not.toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(600)
    })
    expect(screen.getByText("IL")).toBeInTheDocument()
  })

  it("shows the initials at once for a person with no photo", () => {
    render(<PersonAvatar person={{ name: "Ines Laurent" }} />)

    expect(screen.getByText("IL")).toBeInTheDocument()
  })
})
