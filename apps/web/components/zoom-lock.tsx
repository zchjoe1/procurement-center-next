"use client"

/**
 * iOS Safari 从 10 起忽略 viewport 的 user-scalable=no，纯 meta 锁不住缩放。
 * 这里只拦 iOS 的捏合手势（gesturestart/gesturechange）和多指 touchmove；
 * 单指滚动、点击、下拉刷新等正常交互不受影响。
 */
import { useEffect } from "react"

export function ZoomLock() {
  useEffect(() => {
    const block = (event: Event) => event.preventDefault()
    const blockMultiTouch = (event: TouchEvent) => {
      if (event.touches.length > 1) event.preventDefault()
    }
    document.addEventListener("gesturestart", block, { passive: false })
    document.addEventListener("gesturechange", block, { passive: false })
    document.addEventListener("gestureend", block, { passive: false })
    document.addEventListener("touchmove", blockMultiTouch, { passive: false })
    return () => {
      document.removeEventListener("gesturestart", block)
      document.removeEventListener("gesturechange", block)
      document.removeEventListener("gestureend", block)
      document.removeEventListener("touchmove", blockMultiTouch)
    }
  }, [])
  return null
}
