import { useCallback, useLayoutEffect, type RefObject } from "react"

// The body's edge fade, as ReUI data-grid-advanced-27 ships it for a grid
// with no vertical scrollbar (the Budgets page's scroll-fade.ts). Two things
// differ here: the hook reads the grid's own ref, and the mask keeps this
// grid's sideways fade beside it.

/** How far a row fades in from a covered edge. */
const FADE = 24

const VIEWPORT = '[data-slot="scroll-area-viewport"]'

/** Opaque under the header and the totals; each edge between them fades
 *  only while rows sit past it (unset variables: no mask, no fade). The
 *  first layer is scroll-fade-x's own gradient where the grid has it, so the
 *  months still fade sideways; the two intersect. */
export const SCROLL_FADE =
  "[&_[data-slot=scroll-area-viewport]]:mask-intersect [&_[data-slot=scroll-area-viewport]]:[mask-image:var(--scroll-fade-inline,linear-gradient(#000,#000)),linear-gradient(to_bottom,#000_var(--fade-head),var(--fade-top-from)_var(--fade-head),#000_calc(var(--fade-head)+var(--fade-top)),#000_calc(100%-var(--fade-foot)-var(--fade-bottom)),var(--fade-bottom-from)_calc(100%-var(--fade-foot)),#000_calc(100%-var(--fade-foot)))]!"

/** Keeps the fade's variables on `ref`, the element around the scroll area;
 *  the handler it returns goes on that element's `onScrollCapture`. */
export function useScrollFade(ref: RefObject<HTMLElement | null>) {
  const update = useCallback(() => {
    const wrapper = ref.current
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
  }, [ref])

  useLayoutEffect(() => {
    const viewport = ref.current?.querySelector<HTMLElement>(VIEWPORT)
    if (!viewport) return
    update()
    // Rows opening or closing, a filter and the chart band move both edges.
    const observer = new ResizeObserver(update)
    observer.observe(viewport)
    if (viewport.firstElementChild) observer.observe(viewport.firstElementChild)
    return () => observer.disconnect()
  }, [ref, update])

  return update
}
