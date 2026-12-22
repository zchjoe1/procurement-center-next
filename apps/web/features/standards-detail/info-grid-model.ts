import type { ReactNode } from "react"

import type { InfoRowItem } from "@/components/blocks/form-6/components/verification-section"

/** Stable grid row around one existing InfoRowItem (label/value + hints). */
export type InfoGridRow = InfoRowItem & { id: string }

export function toInfoGridRows(rows: InfoRowItem[]): InfoGridRow[] {
  return rows.map((row, index) => ({ ...row, id: `info-${index}` }))
}

/** Blank only when there is nothing to show; "0" and React nodes stay. */
export function isBlankInfoValue(value: ReactNode): boolean {
  return value === null || value === undefined || value === ""
}

/** Display fallback for a blank value, matching the tables' "—" convention. */
export function infoCellValue(value: ReactNode): ReactNode {
  return isBlankInfoValue(value) ? "—" : value
}

/**
 * Plain text for sorting a ReactNode value. Handles strings, numbers, arrays
 * and the element children the standard-detail rows use (font-mono spans,
 * multi-line other-indicator spans); non-text components yield "".
 */
export function infoValueText(value: ReactNode): string {
  if (value === null || value === undefined || typeof value === "boolean") {
    return ""
  }
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "bigint"
  ) {
    return String(value)
  }
  if (Array.isArray(value)) {
    return value
      .map((part) => infoValueText(part))
      .filter(Boolean)
      .join(" ")
  }
  if (typeof value === "object" && "props" in value) {
    const props = (value as { props?: { children?: ReactNode } }).props
    return infoValueText(props?.children)
  }
  return ""
}
