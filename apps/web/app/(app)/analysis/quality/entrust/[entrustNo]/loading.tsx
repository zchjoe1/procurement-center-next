import { QualityDetailSkeleton } from "../../../../_skeletons"

/** 检测明细整页：LIMS 桥可能十几秒，先出贴合真实两栏布局的骨架。 */
export default function Loading() {
  return <QualityDetailSkeleton />
}
