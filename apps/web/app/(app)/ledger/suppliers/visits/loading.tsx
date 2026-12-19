import { StatsSkeleton, TableSkeleton } from "../../../_skeletons"

/** 考察报告：4 张统计卡 + 条件栏 + 10 行表。 */
export default function Loading() {
  return (
    <div className="flex flex-col gap-3">
      <StatsSkeleton count={4} />
      <TableSkeleton rows={10} />
    </div>
  )
}
