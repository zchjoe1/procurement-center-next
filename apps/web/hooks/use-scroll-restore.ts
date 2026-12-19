"use client"

import { useEffect, useLayoutEffect, useRef } from "react"
import { usePathname } from "next/navigation"

/**
 * The scroller differs by width (app-shell.tsx): on phones the document
 * scrolls, so iOS Safari still collapses its floating bottom bar; from md up
 * the shell is a fixed-height frame and the content panel scrolls in its own
 * box (`overflow-y-auto`). Both offsets are remembered here — plus the data
 * grid's own horizontal offset. The browser's own document restoration covers
 * a reload most of the time; it does not cover a client navigation, which
 * mounts the next route at offset 0 before the browser knows what to restore,
 * and it never covers the grid. Remember offsets per route and put them back
 * in a layout effect, i.e. before the browser paints.
 */
const STORAGE_PREFIX = "pcn:scroll:"
const HSTORAGE_PREFIX = "pcn:scroll-x:"

function storageKey(pathname: string) {
  return `${STORAGE_PREFIX}${pathname}`
}

function horizontalKey(pathname: string) {
  return `${HSTORAGE_PREFIX}${pathname}`
}

function findGridViewport(root: HTMLElement | null): HTMLElement | null {
  if (!root) return null
  return root.querySelector<HTMLElement>(
    '[data-slot="data-grid-table-viewport"]'
  )
}

/** From md up the wrapper element is handed the scroller role; below it the
 *  document scrolls (its computed overflow-y stays visible). */
function ownScroller(root: HTMLElement | null): HTMLElement | null {
  if (!root) return null
  const overflowY = window.getComputedStyle(root).overflowY
  return overflowY === "auto" || overflowY === "scroll" ? root : null
}

function currentTop(root: HTMLElement | null): number {
  const scroller = ownScroller(root)
  if (scroller) return scroller.scrollTop
  return window.scrollY || document.documentElement.scrollTop || 0
}

function restoreTop(root: HTMLElement | null, top: number) {
  const next = Math.max(0, top)
  const scroller = ownScroller(root)
  if (scroller) {
    scroller.scrollTop = next
    return
  }
  window.scrollTo(0, next)
}

function scrollRoom(root: HTMLElement | null): number {
  const scroller = ownScroller(root)
  if (scroller) return scroller.scrollHeight - scroller.clientHeight
  return document.documentElement.scrollHeight - window.innerHeight
}

function read(key: string): number {
  try {
    const raw = sessionStorage.getItem(key)
    const value = raw === null ? 0 : Number(raw)
    return Number.isFinite(value) && value >= 0 ? value : 0
  } catch {
    return 0
  }
}

function write(key: string, value: number) {
  try {
    sessionStorage.setItem(key, String(Math.max(0, Math.round(value))))
  } catch {
    // Private mode / disabled storage: no restore, but no crash either.
  }
}

export function useScrollRestore<T extends HTMLElement>() {
  /** Root the data grid is looked up in; the document is what scrolls. */
  const ref = useRef<T | null>(null)
  const pathname = usePathname()
  const keyRef = useRef(pathname)

  // 渲染阶段不能写 ref（react-hooks/refs）；放到 effect 里同步即可，首次渲染
  // 用的是 useRef 的初值，滚回滚监听读到的一直是最新路由。
  useEffect(() => {
    keyRef.current = pathname
  }, [pathname])

  useEffect(() => {
    let frame = 0
    const remember = () => {
      const root = ref.current
      const key = keyRef.current
      write(storageKey(key), currentTop(root))
      const currentGrid = findGridViewport(root)
      if (currentGrid) write(horizontalKey(key), currentGrid.scrollLeft)
    }
    const onScroll = () => {
      if (frame) return
      if (typeof requestAnimationFrame !== "function") {
        remember()
        return
      }
      frame = requestAnimationFrame(() => {
        frame = 0
        remember()
      })
    }
    // A reload fires pagehide, often before the throttled scroll callback.
    const onPageHide = remember

    const grid = findGridViewport(ref.current)
    const scroller = ownScroller(ref.current)
    if (scroller) scroller.addEventListener("scroll", onScroll, { passive: true })
    else window.addEventListener("scroll", onScroll, { passive: true })
    grid?.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("pagehide", onPageHide)
    return () => {
      if (scroller) scroller.removeEventListener("scroll", onScroll)
      else window.removeEventListener("scroll", onScroll)
      grid?.removeEventListener("scroll", onScroll)
      window.removeEventListener("pagehide", onPageHide)
      if (frame && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(frame)
      }
      remember()
    }
  }, [])

  useLayoutEffect(() => {
    const top = read(storageKey(pathname))
    const left = read(horizontalKey(pathname))

    // This lands before first paint, but the routed page can still be growing:
    // a data grid measures itself after hydration, so the document is often
    // only one viewport tall at this instant and clamps the offset to 0. Keep
    // setting it while there is room and it has not landed — about a second at
    // 60fps — and stop on the first frame it holds. A page that simply fits
    // never gets room and costs only the pause on the last frame.
    const root = ref.current
    restoreTop(root, top)
    const grid = findGridViewport(root)
    if (grid) grid.scrollLeft = left
    if (typeof requestAnimationFrame !== "function") return

    let tries = 0
    let frame = 0
    const settle = () => {
      const room = scrollRoom(ref.current)
      // Landing means the scroller is tall enough for the remembered offset
      // and the offset is there. While it is still growing, scroll as far as
      // it goes for the frame but do not call that done — half the content
      // used to look like a successful restore.
      const tallEnough = room >= top
      if (tallEnough) {
        if (Math.abs(currentTop(ref.current) - top) > 2) {
          restoreTop(ref.current, top)
        }
      } else if (room > 0) {
        restoreTop(ref.current, room)
      }
      const landed = tallEnough && Math.abs(currentTop(ref.current) - top) <= 2
      const laterGrid = grid ?? findGridViewport(ref.current)
      if (
        laterGrid &&
        laterGrid.scrollWidth > laterGrid.clientWidth &&
        laterGrid.scrollLeft === 0 &&
        left > 0
      ) {
        laterGrid.scrollLeft = left
      }
      tries += 1
      if (tries < 60 && !landed) frame = requestAnimationFrame(settle)
    }
    frame = requestAnimationFrame(settle)
    return () => {
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame)
    }
  }, [pathname])

  return ref
}
