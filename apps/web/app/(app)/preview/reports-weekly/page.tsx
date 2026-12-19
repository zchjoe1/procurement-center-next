import type { Metadata } from "next"

import { Reviews } from "@/components/blocks/review-2/reviews"

export const metadata: Metadata = {
  title: "周报预览",
  description: "报表中心周报 · review-2 版",
}

export default function ReportsWeeklyPreviewPage() {
  return <Reviews />
}
