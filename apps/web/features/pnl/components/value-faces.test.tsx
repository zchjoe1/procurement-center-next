import { act, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { OWNERS } from "./data"
import { OwnerAvatar } from "./value-faces"

/**
 * jsdom never loads images, so a photo stays "loading" for the whole test:
 * the slow-photo case. The initials must not be in the first render, which is
 * what the server sends and what flashed before each photo on every load.
 */
describe("OwnerAvatar", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  const withPhoto = OWNERS.find((owner) => owner.avatar)!
  const withoutPhoto = OWNERS.find((owner) => !owner.avatar)!

  it("holds the initials back while the photo loads, then shows them", () => {
    vi.useFakeTimers()
    render(<OwnerAvatar ownerId={withPhoto.id} size="sm" />)

    expect(screen.queryByText(withPhoto.initials)).not.toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(600)
    })
    expect(screen.getByText(withPhoto.initials)).toBeInTheDocument()
  })

  it("shows the initials at once for an owner with no photo", () => {
    render(<OwnerAvatar ownerId={withoutPhoto.id} size="sm" />)

    expect(screen.getByText(withoutPhoto.initials)).toBeInTheDocument()
  })
})
