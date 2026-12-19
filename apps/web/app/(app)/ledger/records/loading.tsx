import { TableSkeleton } from "../../_skeletons"

export default function Loading() {
  return (
    <div className="flex flex-col gap-3">
      <TableSkeleton rows={12} />
    </div>
  )
}
