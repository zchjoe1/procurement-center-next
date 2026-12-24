import { toast } from "sonner"

import { downloadFile } from "./audit-query"
import type { AuditEvent } from "./data-types"
import { TOAST_ERROR_ICON, TOAST_SUCCESS_ICON } from "./icons"

const supplierCsvHeader = [
  "供应商",
  "分级",
  "定点",
  "资质(张)",
  "考察(份)",
  "联系人",
  "电话",
  "供货物资",
  "地址",
]

function cell(value: unknown) {
  const text = value == null ? "" : String(value)
  let display = text.trim() === "" || text.trim() === "—" ? "—" : text
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(display)) {
    display = `'${display}`
  }
  return `"${display.replaceAll('"', '""')}"`
}

/** 供应商列表批量导出：只导出供应商字段（带 UTF-8 BOM + 公式注入防护），不混用审计事件列。 */
export function supplierCsv(events: AuditEvent[]): string {
  const rows = events.map((event) => {
    const s = event.supplier
    return [
      s?.name ?? event.resource.name,
      s?.grade ?? "",
      s?.designated ?? "",
      s?.certCount ?? 0,
      s?.visitCount ?? 0,
      s?.contact ?? "—",
      s?.phone ?? "—",
      s?.materials ?? "—",
      s?.address ?? "—",
    ]
      .map(cell)
      .join(",")
  })
  return "\ufeff" + [supplierCsvHeader.map(cell).join(","), ...rows].join("\n")
}

export function exportSupplierCsv(events: AuditEvent[]) {
  const filename = `供应商列表-${new Date().toISOString().slice(0, 10)}.csv`
  const saved = downloadFile(
    filename,
    supplierCsv(events),
    "text/csv;charset=utf-8"
  )
  if (saved) {
    toast.success("导出完成", {
      description: `已导出 ${events.length} 家供应商：${filename}`,
      icon: TOAST_SUCCESS_ICON,
    })
  } else {
    toast.error("导出失败", {
      description: "浏览器阻止了下载。",
      icon: TOAST_ERROR_ICON,
    })
  }
}
