import type { Metadata } from "next"

import { Page as OriginalGridPage } from "@/components/blocks/report-grid/page"

export const metadata: Metadata = {
  title: "日报原版块预览",
  description: "ReUI data-grid-advanced-16 原版布局与色调对照",
}

export default function ReportsOriginalPreviewPage() {
  return <OriginalGridPage />
}
