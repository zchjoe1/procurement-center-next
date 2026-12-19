import { type RefObject, useEffect } from "react"

/**
 * Clears a scroll-driven fade that Chrome leaves behind once a scroller stops
 * overflowing.
 *
 * shadcn's `scroll-fade-y` runs its edge fades on the scroller's own scroll
 * timeline. Scrolled past the end of its range, an animation is `finished`,
 * and when the timeline then goes inactive, because the scroller now fits
 * (a window made taller, a phone turned upright, an error line gone), Chrome
 * holds it at that end instead of dropping it. The top fade then stays over
 * content that no longer scrolls, the logo included, until a reload.
 * Measured 2026-11-10: `currentTime` held at 54%, playState `finished`, on a
 * scroller with no overflow.
 *
 * Restarting the scroller's own animations when it stops overflowing clears
 * the held time, and they pick the timeline straight back up. It watches the
 * scroller and its children, so a change in either size counts. Where
 * `ResizeObserver` or `getAnimations` is missing (jsdom), it does nothing.
 */
export function useScrollFadeReset(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const scroller = ref.current
    if (!scroller || typeof ResizeObserver === "undefined") return

    const overflows = () => scroller.scrollHeight > scroller.clientHeight
    let overflowing = overflows()

    const observer = new ResizeObserver(() => {
      const next = overflows()
      if (overflowing && !next) {
        for (const animation of scroller.getAnimations?.() ?? []) {
          animation.cancel()
          animation.play()
        }
      }
      overflowing = next
    })

    observer.observe(scroller)
    for (const child of scroller.children) observer.observe(child)
    return () => observer.disconnect()
  }, [ref])
}
