import { useRef } from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { GRID_SCROLL_FADE, useGridScrollFade } from "./use-grid-scroll-fade"

/**
 * jsdom has no layout, so the test sets the viewport's sizes itself: a 608px
 * box over 812px of rows, the pro forma's own numbers, under a 28px header
 * and over a 28px footer. What the mask then draws is measured in the browser
 * (docs/VERIFICATION.md).
 */
const VIEWPORT_HEIGHT = 608
const ROWS_HEIGHT = 812
const BAND = 28

function Grid() {
  const ref = useRef<HTMLDivElement>(null)
  const { onScrollCapture } = useGridScrollFade(ref)

  return (
    <div
      ref={ref}
      data-testid="wrapper"
      className={GRID_SCROLL_FADE}
      onScrollCapture={onScrollCapture}
    >
      <div
        data-testid="viewport"
        data-slot="scroll-area-viewport"
        ref={(viewport) => {
          if (!viewport) return
          // In place before the hook's layout effect reads them.
          Object.defineProperty(viewport, "clientHeight", {
            configurable: true,
            value: VIEWPORT_HEIGHT,
          })
          Object.defineProperty(viewport, "scrollHeight", {
            configurable: true,
            value: ROWS_HEIGHT,
          })
          for (const band of viewport.querySelectorAll("thead, tfoot")) {
            Object.defineProperty(band, "offsetHeight", {
              configurable: true,
              value: BAND,
            })
          }
        }}
      >
        <table>
          <thead>
            <tr>
              <th>Year 1</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>186,984</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td>37.2%</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}

function scrollTo(top: number) {
  const viewport = screen.getByTestId("viewport")
  viewport.scrollTop = top
  fireEvent.scroll(viewport)
}

const fade = (name: string) =>
  screen.getByTestId("wrapper").style.getPropertyValue(name)

describe("useGridScrollFade", () => {
  it("fades the bottom edge alone while the grid sits at its top", () => {
    render(<Grid />)

    // The header and the footer stay opaque: the fades start past them.
    expect(fade("--fade-head")).toBe("28px")
    expect(fade("--fade-foot")).toBe("28px")

    expect(fade("--fade-top")).toBe("0px")
    expect(fade("--fade-top-from")).toBe("#000")
    expect(fade("--fade-bottom")).toBe("24px")
    expect(fade("--fade-bottom-from")).toBe("transparent")
  })

  it("fades both edges mid scroll, and only the top one at the end", () => {
    render(<Grid />)

    scrollTo(100)
    expect(fade("--fade-top")).toBe("24px")
    expect(fade("--fade-top-from")).toBe("transparent")
    expect(fade("--fade-bottom")).toBe("24px")
    expect(fade("--fade-bottom-from")).toBe("transparent")

    scrollTo(ROWS_HEIGHT - VIEWPORT_HEIGHT)
    expect(fade("--fade-top-from")).toBe("transparent")
    expect(fade("--fade-bottom")).toBe("0px")
    expect(fade("--fade-bottom-from")).toBe("#000")
  })

  it("grows a fade with the rows past the edge, up to 24px", () => {
    render(<Grid />)

    scrollTo(10)
    expect(fade("--fade-top")).toBe("10px")

    // A sub-pixel remainder counts as the end.
    scrollTo(ROWS_HEIGHT - VIEWPORT_HEIGHT - 0.5)
    expect(fade("--fade-bottom-from")).toBe("#000")
  })
})
