import type { Metadata } from "next"

import { QuoteReport } from "@/features/reports-daily/quote-report"
import { getDailyQuotes } from "@/lib/market-quotes"

export const metadata: Metadata = {
  title: "日报 · 报表中心",
  description: "每日物料行情：有色现货、钢铁原料、期货行情与库存速览。",
}

// 日报沿用报表页这套模版（标题 + 四板块卡 + 工具条 + 明细表 + 合计 + 分页），
// 数据来自真实同步的 market_quote（调度器 market-sync，默认 6 小时一轮）。
// 没同步过时 rows 为空，页面显示「尚未同步」，不拿演示数据冒充。
export default async function ReportsDailyPage() {
  const { rows, quoteDate } = await getDailyQuotes()

  return (
    <div className="flex w-full flex-1 flex-col items-start gap-4">
      <QuoteReport rows={rows} quoteDate={quoteDate} />
    </div>
  )
}
