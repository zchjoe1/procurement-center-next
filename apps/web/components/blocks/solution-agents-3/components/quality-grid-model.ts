import type { QualityDetail } from "@/lib/quality-data"

import type { SampleGroup } from "./data"

const CLEAN = /[\s\u3000]+$/

export type BatchInfoCell = { key: string; label: string; value: string }

/** The five textual registration cells; verdict stays a Badge in its column. */
export function batchInfoCells(detail: QualityDetail): BatchInfoCell[] {
  return [
    { key: "entrustNo", label: "委托编号", value: detail.entrustNo || "—" },
    { key: "sampleName", label: "样品名称", value: detail.sampleName || "—" },
    { key: "spec", label: "规格", value: detail.spec || "—" },
    { key: "origin", label: "产地", value: detail.origin || "—" },
    { key: "testDate", label: "检验日期", value: detail.testDate || "—" },
  ]
}

export type QualityMatrixHeader = {
  key: string
  index: number
  name: string
  standard: string
}

export const MATRIX_SAMPLE_WIDTH = 176
export const MATRIX_ITEM_WIDTH = 96

/** Fixed sample column plus one minimum-width column per test item. */
export function matrixGridMinWidth(headers: QualityMatrixHeader[]): number {
  return MATRIX_SAMPLE_WIDTH + headers.length * MATRIX_ITEM_WIDTH
}

/** Matrix item headers + standard row; same cleaning as `toSampleGroups`. */
export function qualityMatrixHeaders(
  detail: QualityDetail
): QualityMatrixHeader[] {
  return detail.items.map((item, index) => ({
    key: `item-${index}`,
    index,
    name: String(item.name ?? "").replace(CLEAN, "") || "—",
    standard: String(item.standard ?? "").replace(CLEAN, "") || "—",
  }))
}

/** Same query + only-failed filter the matrix has always applied. */
export function filterSampleGroups(
  samples: SampleGroup[],
  query: string,
  onlyFailed: boolean
): SampleGroup[] {
  const needle = query.trim().toLowerCase()
  return samples.filter((sample) => {
    if (onlyFailed && sample.status !== "failed") return false
    if (!needle) return true
    return sample.title.toLowerCase().includes(needle)
  })
}

/** Failed sample count and whether the toolbar row is worth showing. */
export function matrixToolbarState(samples: SampleGroup[]): {
  failedCount: number
  showToolbar: boolean
} {
  const failedCount = samples.filter(
    (sample) => sample.status === "failed"
  ).length
  return { failedCount, showToolbar: samples.length >= 10 || failedCount > 0 }
}
