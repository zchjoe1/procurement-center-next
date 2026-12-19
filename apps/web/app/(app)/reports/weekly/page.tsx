import type { Metadata } from "next"

import { Reviews } from "@/components/blocks/review-2/reviews"
import {
  WEEKLY_PRODUCT,
  WEEKLY_REVIEWS,
  WEEKLY_TOPICS,
} from "@/components/blocks/review-2/data"

export const metadata: Metadata = {
  title: "周报 · 报表中心",
  description: "采购信息周报：本周各材料行情正文与趋势判断。",
}

// 直接用 review-2 的原生 Reviews / ReviewTile，不另写一份结构；
// 数据从 data.ts 的 WEEKLY_* 走（结构与 Review 一致，字段全部由数据控制）。
// ⚠️ WEEKLY_REVIEWS 目前是演示数据，接老项目 weekly_market_items 时替换。
export default function ReportsWeeklyPage() {
  return (
    <Reviews
      product={WEEKLY_PRODUCT}
      topics={WEEKLY_TOPICS}
      reviews={WEEKLY_REVIEWS}
    />
  )
}
