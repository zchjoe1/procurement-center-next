import type { Metadata } from "next"

import { DataGridView } from "@/components/blocks/data-grid-advanced-2/data-grid-view"

export const metadata: Metadata = {
  title: "日报预览",
  description: "报表中心日报 · data-grid-advanced-2 版",
}

export default function ReportsDailyPreviewPage() {
  return <DataGridView />
}
