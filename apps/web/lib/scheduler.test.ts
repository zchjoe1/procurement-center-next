// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { createScheduler, type Job, type JobStatePatch, type JobStateStore } from "./scheduler"

function fakeStore(
  initial?: { lastAt: string },
  config?: { intervalMs?: number; enabled?: boolean }
) {
  type Row = JobStatePatch & { runs: number }
  const rows = new Map<string, Row>()
  if (initial) {
    rows.set("quality-sync", {
      lastAt: initial.lastAt,
      lastOkAt: "",
      status: "ok",
      lastMs: 0,
      error: "",
      runs: 1,
    })
  }
  const configs = new Map<string, { intervalMs?: number; enabled?: boolean }>()
  if (config) configs.set("quality-sync", config)
  const store: JobStateStore = {
    async read(name) {
      const row = rows.get(name)
      return row ? { lastAt: row.lastAt } : null
    },
    async write(name, patch) {
      const previous = rows.get(name)
      rows.set(name, { ...patch, runs: (previous?.runs ?? 0) + 1 })
    },
    async readConfig(name) {
      const config = configs.get(name)
      return config
        ? {
            intervalMs: config.intervalMs ?? 0,
            enabled: config.enabled ?? true,
          }
        : null
    },
    async writeConfig(name, patch) {
      configs.set(name, { ...configs.get(name), ...patch })
    },
  }
  return { store, rows, configs }
}

function job(overrides: Partial<Job> = {}): Job {
  return {
    name: "quality-sync",
    intervalMs: 10_000,
    startupDelayMs: 5_000,
    run: vi.fn(async () => ({ ok: true, message: "done" })),
    ...overrides,
  }
}

describe("调度器", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it("单轮耗时超过阈值时记慢日志，状态仍是成功", async () => {
    const { store, rows } = fakeStore()
    const logs: string[] = []
    const task = job()
    const scheduler = createScheduler([task], store, {
      log: (message) => logs.push(message),
      slowWarnMs: 0,
    })

    await scheduler.start()
    await vi.advanceTimersByTimeAsync(5_000)
    expect(logs.some((line) => line.includes("耗时") && line.includes("quality-sync"))).toBe(true)
    expect(rows.get("quality-sync")?.status).toBe("ok")
    expect(rows.get("quality-sync")?.error).toBe("")
    scheduler.stop()
  })

  it("按启动延迟首跑，之后按间隔跑，stop 后彻底停", async () => {
    const { store } = fakeStore()
    const task = job()
    const scheduler = createScheduler([task], store)

    await scheduler.start()
    await vi.advanceTimersByTimeAsync(4_999)
    expect(task.run).toHaveBeenCalledTimes(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(task.run).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(10_000)
    expect(task.run).toHaveBeenCalledTimes(2)

    scheduler.stop()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(task.run).toHaveBeenCalledTimes(2)
  })

  it("任务抛错不外泄，记 warn 且下一轮照常跑", async () => {
    const { store, rows } = fakeStore()
    const run = vi
      .fn<Job["run"]>()
      .mockRejectedValueOnce(new Error("桥忙"))
      .mockResolvedValueOnce({ ok: true })
    const task = job({ run })
    const scheduler = createScheduler([task], store)

    await expect(scheduler.runJob(task)).resolves.toBeUndefined()
    expect(rows.get("quality-sync")?.status).toBe("warn")
    expect(rows.get("quality-sync")?.error).toContain("桥忙")

    await expect(scheduler.runJob(task)).resolves.toBeUndefined()
    expect(rows.get("quality-sync")?.status).toBe("ok")
    expect(rows.get("quality-sync")?.error).toBe("")
    expect(rows.get("quality-sync")?.runs).toBe(2)
  })

  it("停机期间漏跑时启动后尽快补一次", async () => {
    const stale = new Date(Date.now() - 3_600_000).toISOString()
    const { store } = fakeStore({ lastAt: stale })
    const task = job({
      intervalMs: 60_000,
      startupDelayMs: 90_000,
      catchUp: true,
    })
    const scheduler = createScheduler([task], store)

    await scheduler.start()
    await vi.advanceTimersByTimeAsync(1_500)
    expect(task.run).toHaveBeenCalledTimes(1)
  })

  it("页面覆盖间隔下一轮生效，停用后本轮结束不再排程", async () => {
    const { store } = fakeStore(undefined, { intervalMs: 30_000 })
    const task = job({ intervalMs: 10_000, startupDelayMs: 0 })
    const scheduler = createScheduler([task], store)

    await scheduler.start()
    await vi.advanceTimersByTimeAsync(1)
    expect(task.run).toHaveBeenCalledTimes(1)
    // 默认间隔 10s 不会跑；覆盖间隔 30s 才跑第二轮。
    await vi.advanceTimersByTimeAsync(10_000)
    expect(task.run).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(task.run).toHaveBeenCalledTimes(2)
  })

  it("停用的任务不注册首跑，启用后 scheduleJob 重新排程", async () => {
    const { store } = fakeStore(undefined, { enabled: false })
    const task = job({ startupDelayMs: 0 })
    const scheduler = createScheduler([task], store)

    await scheduler.start()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(task.run).toHaveBeenCalledTimes(0)

    // API 写 enabled=true 后调 scheduleJob：重新挂上计时器并执行。
    store.writeConfig("quality-sync", { enabled: true })
    expect(scheduler.scheduleJob("quality-sync")).toBe(true)
    await vi.advanceTimersByTimeAsync(1)
    expect(task.run).toHaveBeenCalledTimes(1)

    // 已在排程中的任务不重复挂。
    expect(scheduler.scheduleJob("quality-sync")).toBe(false)
    scheduler.stop()
  })

  it("未知任务名 scheduleJob 返回 false", async () => {
    const { store } = fakeStore()
    const scheduler = createScheduler([job()], store)
    expect(scheduler.scheduleJob("no-such-job")).toBe(false)
  })

  it("水位时间每次 run 现取，不锁在模块加载那一刻", async () => {
    const { store, rows } = fakeStore()
    let current = Date.parse("2026-01-01T00:00:00.000Z")
    const scheduler = createScheduler([job()], store, {
      now: () => new Date(current),
    })

    await scheduler.runJob(job())
    expect(rows.get("quality-sync")?.lastAt).toBe("2026-01-01T00:00:00.000Z")

    current = Date.parse("2026-06-01T00:00:00.000Z")
    await scheduler.runJob(job())
    expect(rows.get("quality-sync")?.lastAt).toBe("2026-06-01T00:00:00.000Z")
  })

  it("影子模式只记状态，不调用真正的同步", async () => {
    const { store, rows } = fakeStore()
    const task = job()
    const scheduler = createScheduler([task], store, { shadow: true })

    await scheduler.runJob(task)
    expect(task.run).not.toHaveBeenCalled()
    expect(rows.get("quality-sync")?.status).toBe("shadow")
  })

  it("同步返回 ok:false 时记 warn，但不抛也不中断", async () => {
    const { store, rows } = fakeStore()
    const task = job({
      run: vi.fn(async () => ({ ok: false, message: "另一任务占用桥" })),
    })
    const scheduler = createScheduler([task], store)

    await expect(scheduler.runJob(task)).resolves.toBeUndefined()
    expect(rows.get("quality-sync")?.status).toBe("warn")
    expect(rows.get("quality-sync")?.error).toBe("另一任务占用桥")
  })
})
