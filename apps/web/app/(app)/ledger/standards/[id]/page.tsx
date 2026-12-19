import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { StandardDetailView } from "@/features/standards-detail/standard-detail"
import { getStandardDetail } from "@/lib/standards-data"

type PageProps = { params: Promise<{ id: string }> }

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { id } = await params
  const detail = await getStandardDetail(Number(id))
  return {
    title: detail ? `${detail.materialName} ${detail.standardNo}` : "标准详情",
    description: detail
      ? `${detail.materialName} ${detail.grade} · ${detail.standardNo}`
      : "标准知识库",
  }
}

export default async function StandardDetailPage({ params }: PageProps) {
  const { id } = await params
  const numericId = Number(id)
  const detail = Number.isInteger(numericId)
    ? await getStandardDetail(numericId)
    : null

  // 查不到就真的 404，不渲染空壳让抓取/链接误以为存在。
  if (!detail) notFound()

  return (
    <div className="flex w-full flex-1 flex-col items-start gap-3">
      <BackLink />
      <StandardDetailView detail={detail} />
    </div>
  )
}

function BackLink() {
  return (
    <Button
      variant="ghost"
      size="sm"
      className="-ml-2 text-muted-foreground"
      nativeButton={false}
      render={<Link href="/ledger/standards" />}
    >
      <ArrowLeftIcon aria-hidden="true" />
      返回标准知识库
    </Button>
  )
}
