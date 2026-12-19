import { PageSkeleton } from "./_skeletons"

/**
 * 业务页的默认加载态。绝大多数页面是「统计卡 + 一张表」，所以这里铺同一套
 * 骨架；表格页另有更贴合的 loading.tsx（见记录 / 标准库 / 供应商 / 考察报告）。
 */
export default function Loading() {
  return <PageSkeleton />
}
