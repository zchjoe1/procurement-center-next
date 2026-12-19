"use client"

import { DownloadIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

import { useExportAction } from "./export-action"

/**
 * The dashboard's Export, in the app header since 2026-11-11: a ghost button,
 * like search and notifications beside it (the block's was outline), its
 * label hidden below sm. It saves the invoice queue's current view, which
 * RevenueDashboard publishes (export-action.ts).
 */
export function ExportButton() {
  const action = useExportAction()

  // 页面没发布导出动作就整颗不渲染：留着会是个点了没反应的按钮
  // （首页 2026-11-27 换掉发票队列后已不再发布）。
  if (!action) return null

  return (
    <Button
      type="button"
      variant="ghost"
      size="default"
      aria-label="Export invoices"
      disabled={action.disabled}
      onClick={() => action.run()}
    >
      <DownloadIcon data-icon="inline-start" aria-hidden="true" />
      <span className="hidden sm:inline">Export</span>
    </Button>
  )
}
