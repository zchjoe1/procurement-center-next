import { useCallback, useSyncExternalStore } from "react"

const MOBILE_BREAKPOINT = 768

/**
 * True below `breakpoint` (768px unless given), false during SSR and
 * hydration.
 *
 * `shadcn add sidebar` writes the stock version of this hook, a `useState` +
 * `useEffect` pair that sets state inside the effect, which
 * `react-hooks/set-state-in-effect` rejects and fails `pnpm lint`. This is the
 * same breakpoint and the same `matchMedia` subscription through
 * `useSyncExternalStore`, which sets no state in an effect. A later
 * `shadcn add --overwrite` of anything that pulls in `sidebar` restores the
 * stock file; keep this one.
 *
 * The breakpoint argument is ReUI's: Dialog 10 (the account settings dialog)
 * calls `useIsMobile(1024)` to turn its tab rail into a scrolling strip below
 * `lg`, as its reui.io preview does (a strip at 900px wide). The stock hook
 * takes no argument and would switch at 768.
 */
export function useIsMobile(breakpoint = MOBILE_BREAKPOINT) {
  const query = `(max-width: ${breakpoint - 1}px)`

  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query)
      mql.addEventListener("change", onChange)
      // 部分嵌入/自动化环境改视口时不派发 MediaQueryList change，但会发 resize；
      // 两个都听，快照仍由 matchMedia 读，保证真实浏览器与测试环境一致。
      window.addEventListener("resize", onChange)
      return () => {
        mql.removeEventListener("change", onChange)
        window.removeEventListener("resize", onChange)
      }
    },
    [query]
  )

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  )
}
