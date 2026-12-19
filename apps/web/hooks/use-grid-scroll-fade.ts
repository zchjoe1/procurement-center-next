import { useCallback, useLayoutEffect, type RefObject } from "react"

/** How far a row fades in from a covered edge. */
const FADE = 24

const VIEWPORT = '[data-slot="scroll-area-viewport"]'

/**
 * The mask for the element `useGridScrollFade` measures: opaque over the
 * sticky header and the pinned footer, and each edge between them fades only
 * while rows sit past it. Unset variables make the gradient invalid, so until
 * the hook has measured there is no mask and no fade.
 */
export const GRID_SCROLL_FADE =
  "[mask-image:linear-gradient(to_bottom,#000_var(--fade-head),var(--fade-top-from)_var(--fade-head),#000_calc(var(--fade-head)+var(--fade-top)),#000_calc(100%-var(--fade-foot)-var(--fade-bottom)),var(--fade-bottom-from)_calc(100%-var(--fade-foot)),#000_calc(100%-var(--fade-foot)))]"

/**
 * A data grid that scrolls its rows under a sticky header and a pinned footer
 * with no vertical scrollbar: the rows fade at an edge while there are more
 * past it, which is what says the grid scrolls.
 *
 * Pass the ref of the element that wraps the grid's scroll area, and give
 * that element `GRID_SCROLL_FADE` in its classes and the returned
 * `onScrollCapture`. The hook is the Budget grid's
 * (features/budgets/components/scroll-fade.ts), which masks its viewport
 * instead; the wrapper is masked here so a viewport keeps a mask of its own,
 * such as a sideways scroll-fade-x.
 */
export function useGridScrollFade(
  wrapperRef: RefObject<HTMLDivElement | null>
) {
  const update = useCallback(() => {
    const wrapper = wrapperRef.current
    const viewport = wrapper?.querySelector<HTMLElement>(VIEWPORT)
    if (!wrapper || !viewport) return
    const above = Math.max(0, viewport.scrollTop)
    const below = Math.max(
      0,
      viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop
    )
    const set = (name: string, value: string) =>
      wrapper.style.setProperty(name, value)
    set(
      "--fade-head",
      `${viewport.querySelector("thead")?.offsetHeight ?? 0}px`
    )
    set(
      "--fade-foot",
      `${viewport.querySelector("tfoot")?.offsetHeight ?? 0}px`
    )
    set("--fade-top", `${Math.min(FADE, above)}px`)
    set("--fade-bottom", `${Math.min(FADE, below)}px`)
    // A sub-pixel remainder at either end counts as none.
    set("--fade-top-from", above > 1 ? "transparent" : "#000")
    set("--fade-bottom-from", below > 1 ? "transparent" : "#000")
  }, [wrapperRef])

  useLayoutEffect(() => {
    const viewport = wrapperRef.current?.querySelector<HTMLElement>(VIEWPORT)
    if (!viewport) return
    update()
    // Rows opening, closing or being added move both edges.
    const observer = new ResizeObserver(update)
    observer.observe(viewport)
    if (viewport.firstElementChild) observer.observe(viewport.firstElementChild)
    return () => observer.disconnect()
  }, [wrapperRef, update])

  return { onScrollCapture: update }
}
