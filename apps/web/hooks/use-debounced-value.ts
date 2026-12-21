"use client"

import { useEffect, useState } from "react"

/**
 * 输入类状态防抖：值停下 delayMs 后才更新（首帧直接用初值，不延迟渲染）。
 * 用于搜索框：避免每敲一键就发一次全量查询（性能审计 P1-2）。
 */
export function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    if (Object.is(value, debounced)) return
    const timer = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(timer)
  }, [value, debounced, delayMs])

  return debounced
}
