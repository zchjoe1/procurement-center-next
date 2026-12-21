import { act, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { useDebouncedValue } from "./use-debounced-value"

afterEach(() => {
  vi.useRealTimers()
})

describe("useDebouncedValue", () => {
  it("首帧直接返回初值", () => {
    const { result } = renderHook(() => useDebouncedValue("abc", 250))
    expect(result.current).toBe("abc")
  })

  it("连续输入只在停顿后更新，不会每键触发一次", () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(
      ({ value }: { value: string }) => useDebouncedValue(value, 250),
      { initialProps: { value: "" } }
    )

    rerender({ value: "A" })
    act(() => vi.advanceTimersByTime(120))
    rerender({ value: "A6" })
    act(() => vi.advanceTimersByTime(120))
    rerender({ value: "A68" })
    expect(result.current).toBe("")

    act(() => vi.advanceTimersByTime(200))
    expect(result.current).toBe("")

    act(() => vi.advanceTimersByTime(50))
    expect(result.current).toBe("A68")
  })

  it("组件卸载时取消未触发的计时器", () => {
    vi.useFakeTimers()
    const { rerender, unmount } = renderHook(
      ({ value }: { value: string }) => useDebouncedValue(value, 250),
      { initialProps: { value: "x" } }
    )
    rerender({ value: "xy" })
    unmount()
    expect(() => act(() => vi.advanceTimersByTime(500))).not.toThrow()
  })
})
