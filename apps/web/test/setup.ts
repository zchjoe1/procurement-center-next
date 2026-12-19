import "@testing-library/jest-dom/vitest"

import { cleanup } from "@testing-library/react"
import { afterEach } from "vitest"

/**
 * Web Storage, guarded.
 *
 * Under Vitest 4 on Node 25, Node's own experimental `localStorage` global
 * shadowed jsdom's Storage. Without `--localstorage-file` that global is an
 * empty object with no methods, so every test that touched the theme failed
 * with "not a function" instead of on what it asserts. Node 22 and 24 have no
 * such global unless a flag turns it on. Vitest 5 hands the tests jsdom's own
 * Storage on Node 22, 24 and 25 alike, so today this guard installs nothing. It
 * stays because that failure is cheap to prevent and slow to diagnose.
 *
 * Detect and replace rather than assume: whenever `setItem` works, jsdom's own
 * Storage is left alone, and otherwise the in-memory Storage below takes its
 * place.
 */
function createMemoryStorage(): Storage {
  const entries = new Map<string, string>()

  return {
    get length() {
      return entries.size
    },
    key: (index: number) => [...entries.keys()][index] ?? null,
    getItem: (key: string) => entries.get(String(key)) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(String(key), String(value))
    },
    removeItem: (key: string) => {
      entries.delete(String(key))
    },
    clear: () => {
      entries.clear()
    },
  } as Storage
}

// node 环境（API 路由测试用 @vitest-environment node）没有 window/document，
// 这些 DOM-only 的垫片只在 jsdom 下安装；加守卫让同一份 setup 兼容两种环境。
const hasDom = typeof window !== "undefined" && typeof document !== "undefined"

for (const name of ["localStorage", "sessionStorage"] as const) {
  if (hasDom && typeof window[name]?.setItem !== "function") {
    Object.defineProperty(window, name, {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    })
  }
}

/**
 * Per-test teardown.
 *
 * `cleanup` unmounts between tests. Without it a `getByRole` that should match
 * one element matches several, and the failure reads as a duplicate-element bug
 * in the component rather than as leakage from the previous test.
 *
 * Clearing storage and the root class matters here specifically because
 * next-themes writes to both: one test choosing dark would otherwise decide the
 * starting theme of every test after it.
 */
afterEach(() => {
  if (!hasDom) return
  cleanup()
  window.localStorage.clear()
  document.documentElement.className = ""
})

/**
 * ResizeObserver: used by the ReUI data-grid for column sizing and by several
 * Base UI popups. Absent, those components throw on mount and every test in the
 * file fails for a reason unrelated to what it asserts.
 */
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver ??=
  ResizeObserverStub as unknown as typeof ResizeObserver

/**
 * matchMedia: read by next-themes to resolve the "system" theme, and by every
 * responsive or reduced-motion branch. `matches: false` means the suite runs as
 * a light-theme desktop viewport unless a test overrides it.
 */
if (hasDom && !window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
}

// Base UI measures popups with this before positioning them. jsdom returns 0
// for every dimension, which is fine, but the method has to exist.
if (hasDom && typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {}
}

/**
 * The scroll area waits on its viewport's animations before it settles. jsdom
 * has no Web Animations API, so the call throws from inside an effect, outside
 * any test's await. That surfaces as unhandled errors printed alongside
 * PASSING tests rather than as a failure, which is why it is stubbed here
 * rather than left to be discovered.
 */
if (hasDom && typeof Element !== "undefined" && !Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => []
}

/**
 * Pointer capture: Sonner captures the pointer on a toast's pointerdown, so a
 * click on a toast's action (Undo) would throw. jsdom has no pointer capture.
 */
if (hasDom && typeof Element !== "undefined" && !Element.prototype.setPointerCapture) {
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.releasePointerCapture = () => {}
  Element.prototype.hasPointerCapture = () => false
}
