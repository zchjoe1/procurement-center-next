import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { VisitArticle } from "@/features/ledger/suppliers/visit-article"
import { getVisitDetail } from "@/lib/supplier-visits"

type PageProps = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const numericId = Number(id)
  const detail = Number.isInteger(numericId) ? await getVisitDetail(numericId) : null
  if (!detail) return { title: "考察报告" }
  return {
    title: `${detail.supplier} · 考察报告`,
    description: `${detail.supplier} · ${detail.theme} · 考察日期 ${detail.visitDate}`,
  }
}

/**
 * 考察报告详情（独立页，可分享、可打印）。
 *
 * 库里只有 10 篇，id 就是 supplier_visit.id；查不到的 id 直接 notFound()，
 * 不静默渲染空壳。照片文件按 data/uploads 实际存在与否决定渲染图片还是占位。
 */
export default async function SupplierVisitDetailPage({ params }: PageProps) {
  const { id } = await params
  const numericId = Number(id)
  const detail = Number.isInteger(numericId) ? await getVisitDetail(numericId) : null
  if (!detail) notFound()

  return <VisitArticle detail={detail} />
}
