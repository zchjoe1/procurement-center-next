import type { BadgeProps } from "@/components/reui/badge"

import type { QualityDetail } from "@/lib/quality-data"

// 检测明细页的数据形状：一块委托 → 若干样品（时间线的一步）→ 每个样品下
// 逐项检测（一步里的若干条记录）。与 solution-agents-3 的「一次运行 → 步骤 →
// 工具调用」一一对应，只换语义，版式不动。

export type CheckStatus = "pass" | "fail" | "undecided"

export type QualityCheck = {
  id: string
  /** 检测项目，如「抗折强度」。 */
  name: string
  /** 标准区间，如「≥ 4.5」。 */
  standard: string
  /** 该样品这一项的实测值，空串即还没出结果。 */
  value: string
  status: CheckStatus
}

export type SampleStatus = "completed" | "failed" | "pending"

export type SampleGroup = {
  /** 时间线上的步号，从 1 开始。 */
  id: number
  /** 样品编号。 */
  title: string
  status: SampleStatus
  summary: string
  checks: QualityCheck[]
  /** 超出标准的项，用来拼提示条。 */
  failures: QualityCheck[]
}

const CHECK_BADGE: Record<
  CheckStatus,
  { label: string; variant: BadgeProps["variant"] }
> = {
  pass: { label: "合格", variant: "success-light" },
  fail: { label: "超标", variant: "destructive-light" },
  undecided: { label: "未判定", variant: "secondary" },
}

export function checkBadge(status: CheckStatus) {
  return CHECK_BADGE[status]
}

/** 判定结论 → 页头徽标。判定文字里没有结论时按「检测中」显示。 */
export function verdictBadge(verdict: string): {
  label: string
  variant: BadgeProps["variant"]
} {
  if (/不合格|不符合|判退|拒收/.test(verdict)) {
    return { label: "不合格", variant: "destructive-light" }
  }
  if (/让步|特采|降级/.test(verdict)) {
    return { label: "让步接收", variant: "warning-light" }
  }
  if (/合格|符合|通过/.test(verdict)) {
    return { label: "合格", variant: "success-light" }
  }
  // LIMS 已批准批常缺 pddate/presult，留在在检队列按原状态显示，不能被兜底成「检测中」
  if (/已批准|批准/.test(verdict)) {
    return { label: "已批准", variant: "success-light" }
  }
  return { label: "检测中", variant: "info-light" }
}

const CLEAN = /[\s\u3000]+$/

/** 委托明细 → 时间线数据：每个样品一步，步内是该样品逐项实测值。 */
export function toSampleGroups(detail: QualityDetail): SampleGroup[] {
  return detail.sampleIds.map((sampleId, sampleIndex) => {
    const checks: QualityCheck[] = detail.items.map((item, itemIndex) => {
      const value = String(item.results[sampleIndex]?.value ?? "").trim()
      const pass = item.results[sampleIndex]?.pass
      const status: CheckStatus = !value
        ? "undecided"
        : pass === false
          ? "fail"
          : pass === true
            ? "pass"
            : "undecided"

      return {
        id: `${sampleIndex}-${itemIndex}`,
        name: String(item.name ?? "").replace(CLEAN, "") || "—",
        standard: String(item.standard ?? "").replace(CLEAN, "") || "—",
        value,
        status,
      }
    })

    const failures = checks.filter((check) => check.status === "fail")
    const measured = checks.filter((check) => check.value !== "")
    const status: SampleStatus = failures.length
      ? "failed"
      : measured.length
        ? "completed"
        : "pending"

    const summary = failures.length
      ? `${checks.length} 项检测里 ${failures.length} 项超出标准：${failures
          .map((check) => check.name)
          .join("、")}`
      : measured.length
        ? `${checks.length} 项检测全部在标准范围内。`
        : "该样品还没有实测结果，等检测出数。"

    return {
      id: sampleIndex + 1,
      title: sampleId,
      status,
      summary,
      checks,
      failures,
    }
  })
}

// ── 矩阵汇总 ────────────────────────────────────────────────────────────────
// 概览条与「超标清单」都吃这一份聚合：样品数、有超标的样品数、实测值总数、
// 超标格数，以及每个检测项超了几件、最差值是多少。全部由矩阵现算，不另取数。

export type FailItem = {
  name: string
  standard: string
  count: number
  worst: string
}

export type MatrixSummary = {
  samples: number
  /** 有实测值且没有超标的样品。 */
  passSamples: number
  failedSamples: number
  /** 还没有任何实测值的样品，不能算合格。 */
  pendingSamples: number
  measured: number
  /** 真正判定为 pass 的实测值。 */
  passCells: number
  failCells: number
  /** 已出值但没有标准/未判定的实测值，不能算 pass。 */
  undecidedCells: number
  itemCount: number
  failures: FailItem[]
}

/** 越小越好的标准（≤ / <）取最大值为最差；越大越好（≥ / >）取最小值。 */
function worseThan(a: string, b: string, standard: string) {
  const left = Number(a.replace(/[^\d.-]/g, ""))
  const right = Number(b.replace(/[^\d.-]/g, ""))
  if (!Number.isFinite(left)) return b
  if (!Number.isFinite(right)) return a
  const lowerIsBetter = /[≤<]/.test(standard) && !/[≥>]/.test(standard)
  return lowerIsBetter ? (left > right ? a : b) : left < right ? a : b
}

export function summarizeMatrix(detail: QualityDetail): MatrixSummary {
  const groups = toSampleGroups(detail)
  const failures = new Map<string, FailItem>()
  let measured = 0
  let passCells = 0
  let failCells = 0
  let undecidedCells = 0

  for (const group of groups) {
    for (const check of group.checks) {
      if (check.value === "") continue
      measured++
      if (check.status === "pass") {
        passCells++
        continue
      }
      if (check.status !== "fail") {
        undecidedCells++
        continue
      }
      failCells++
      const existing = failures.get(check.name)
      if (existing) {
        existing.count++
        existing.worst = worseThan(existing.worst, check.value, check.standard)
      } else {
        failures.set(check.name, {
          name: check.name,
          standard: check.standard,
          count: 1,
          worst: check.value,
        })
      }
    }
  }

  return {
    samples: groups.length,
    passSamples: groups.filter((group) => group.status === "completed").length,
    failedSamples: groups.filter((group) => group.status === "failed").length,
    pendingSamples: groups.filter((group) => group.status === "pending").length,
    measured,
    passCells,
    failCells,
    undecidedCells,
    itemCount: detail.items.length,
    failures: [...failures.values()].sort((a, b) => b.count - a.count),
  }
}
