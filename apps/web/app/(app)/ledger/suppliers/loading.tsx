import { TableSkeleton } from "../../_skeletons"

/** 供应商档案：构成区块 + 一张表，表格骨架与 DataGrid 行高对齐。 */
export default function Loading() {
  return (
    <div className="flex flex-col gap-3">
      <TableSkeleton rows={10} />
    </div>
  )
}
