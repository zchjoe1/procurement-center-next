import { type ReportDateRange } from "./data"
import { NavbarActions } from "./navbar-actions"

/**
 * 报告区间工具条。
 * 面包屑已删除：应用外壳顶部已有「分析 > 采购分析」，这里再来一条
 * Home > Operations > Fulfillment 会重复。
 */
export function Navbar({
  range,
  onRangeChange,
}: {
  range: ReportDateRange
  onRangeChange: (range: ReportDateRange) => void
}) {
  return (
    <header
      className="flex min-h-9 w-full shrink-0 items-center justify-end gap-2 pb-1"
      aria-label="采购分析工具条"
    >
      <NavbarActions range={range} onRangeChange={onRangeChange} />
    </header>
  )
}