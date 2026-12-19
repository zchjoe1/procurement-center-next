import { toast } from "sonner"

import { driverLabel, driverOf } from "./budget-math"
import type { Line } from "./data"
import { formatMoney } from "./format"
import { TOAST_SUCCESS_ICON } from "./icons"
import {
  UNDO_TOAST_MS,
  type SyncTarget,
} from "./project-budget-constants"

/** 库存快照时间固定按 Asia/Shanghai 拼成 YYYY-MM-DD HH:mm。
 *  SSR 跑在 UTC、浏览器是 GMT+8，getHours() 这类本地时区方法两端文本会差
 *  8 小时，React 判定 hydration 不匹配后重建整棵表格树。固定时区让服务端与
 *  客户端算出完全相同的文本；formatToParts 按类型取值，绕开 ICU 分隔符差异。
 *  不用 toISOString()：那是 UTC，同样会差 8 小时。 */
function formatInventoryTime(iso: string): string {
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso))
  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value ?? ""
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}`
}

/**
 * 轮询产品链路的同步是否跑完。超时返回 false —— 上游一轮上桥约 22 秒，
 * 等到 60 秒还在跑就说明桥慢，这时不该继续占着按钮，让用户自己刷新。
 */
async function waitForInventorySync(target: SyncTarget, timeoutMs = 60_000) {
  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 3000))
    try {
      const res = await fetch(`/api/inventory/sync?target=${target}`, {
        cache: "no-store",
      })
      if (!res.ok) return false
      const json = (await res.json()) as { running?: boolean }
      if (!json.running) return true
    } catch {
      return false
    }
  }
  return false
}

/** One toast shape for every write: success icon, and Undo when it can. */
function notify(title: string, description: string, undo?: () => void) {
  toast.success(title, {
    icon: TOAST_SUCCESS_ICON,
    description,
    duration: undo ? UNDO_TOAST_MS : undefined,
    action: undo ? { label: "Undo", onClick: undo } : undefined,
  })
}

/** What a reserve move pays for, in the change log. */
function moveDetail(line: Line, amount: number, covering: boolean) {
  const driver = driverOf(line)
  const what =
    !driver || driver.kind === "fixed"
      ? "the fixed fee"
      : driverLabel(driver, line)
  return covering
    ? `${formatMoney(amount)} from contingency for ${what}`
    : `${formatMoney(amount)} back to contingency`
}

export { formatInventoryTime, moveDetail, notify, waitForInventorySync }
