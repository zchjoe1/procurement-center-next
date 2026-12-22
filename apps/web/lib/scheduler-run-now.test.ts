// @vitest-environment node
import { describe, expect, it, vi } from "vitest"

import { createScheduler, type Job, type JobStatePatch, type JobStateStore } from "./scheduler"

function fakeStore() {
  const rows = new Map<string, JobStatePatch & { runs: number }>()
  const store: JobStateStore = {
    async read() {
      return null
    },
    async write(name, patch) {
      const previous = rows.get(name)
      rows.set(name, { ...patch, runs: (previous?.runs ?? 0) + 1 })
    },
    async readConfig() {
      return null
    },
    async writeConfig() {},
  }
  return { store, rows }
}

function makeJob(name: string, run: Job["run"]): Job {
  return { name, intervalMs: 60_000, startupDelayMs: 1_000, run }
}

describe("scheduler.runNow（设置页立即运行）", () => {
  it("手动补跑会执行一次并把结果写进 job_state", async () => {
    const { store, rows } = fakeStore()
    const run = vi.fn(async () => ({ ok: true, message: "补跑完成" }))
    const scheduler = createScheduler([makeJob("db-backup", run)], store)

    const result = await scheduler.runNow("db-backup")

    expect(run).toHaveBeenCalledTimes(1)
    expect(result.ok).toBe(true)
    expect(rows.get("db-backup")?.status).toBe("ok")
    expect(rows.get("db-backup")?.runs).toBe(1)
  })

  it("同一任务在跑时返回 running，不并发执行第二次", async () => {
    const { store } = fakeStore()
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const run = vi.fn(async () => {
      await gate
      return { ok: true, message: "慢任务" }
    })
    const scheduler = createScheduler([makeJob("inventory-sync", run)], store)

    const first = scheduler.runNow("inventory-sync")
    // 让第一次进入 run 后再点第二次
    await Promise.resolve()
    const second = await scheduler.runNow("inventory-sync")
    release()
    const firstResult = await first

    expect(second.running).toBe(true)
    expect(second.ok).toBe(false)
    expect(firstResult.ok).toBe(true)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it("未知任务返回 notFound，不抛错", async () => {
    const { store } = fakeStore()
    const scheduler = createScheduler([], store)

    const result = await scheduler.runNow("no-such-job")

    expect(result.notFound).toBe(true)
    expect(result.ok).toBe(false)
  })

  it("任务抛错时返回 ok:false 并如实写 error，不往外抛", async () => {
    const { store, rows } = fakeStore()
    const run = vi.fn(async () => {
      throw new Error("桥挂了")
    })
    const scheduler = createScheduler([makeJob("quality-sync", run)], store)

    const result = await scheduler.runNow("quality-sync")

    expect(result.ok).toBe(false)
    expect(result.message).toContain("桥挂了")
    expect(rows.get("quality-sync")?.status).toBe("warn")
    expect(rows.get("quality-sync")?.error).toContain("桥挂了")
  })
})
