import Link from "next/link"
import { ArrowLeft, ImageOff } from "lucide-react"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Item, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item"
import type { VisitDetail } from "@/lib/supplier-visits"

import { PrintButton } from "./print-button"

/**
 * 考察报告详情：照 blog-6 的阅读排版语言（`components/blocks/blog-6`）。
 *
 * 照搬的部分：单列 max-w-3xl、面包屑、大标题、副标题 dek、署名行、正文分段、
 * 尾部一块延伸阅读。
 * 按考察报告改造的部分（否则会为了套模板编造数据）：
 * - 没有封面图（不拿现场照片冒充）
 * - 没有「6 min read」、没有作者头像与职位
 * - 署名行是纯文本：考察人员 / 考察日期 / 照片 N 张 / 报告主题
 * - 尾部 Read Next → 同供应商的其他考察，没有就空态，不拿别家凑数
 * - 补顶部操作区（返回列表 / 打印，390 也在）与正文后的照片网格
 */

/** 考察人员首字母：多个人名时取第一个字。 */
function initialOf(personnel: string) {
  const first = (personnel ?? "").trim().split(/[、,，\s]/)[0] ?? ""
  return first ? Array.from(first)[0] : "考"
}

function Dot() {
  return <span aria-hidden="true" className="hidden size-[3px] shrink-0 rounded-full bg-muted-foreground/60 sm:block" />
}

function Byline({ detail, photoCount }: { detail: VisitDetail; photoCount: number }) {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-y border-border py-3.5 text-[13px] text-muted-foreground">
      <span
        aria-hidden="true"
        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-info/15 text-[11px] font-semibold text-info-foreground print:hidden"
      >
        {initialOf(detail.personnel)}
      </span>
      <span>
        考察人员 <b className="font-semibold text-foreground">{detail.personnel || "未记录"}</b>
      </span>
      <Dot />
      <span>
        考察日期 <b className="font-semibold text-foreground tabular-nums">{detail.visitDate || "—"}</b>
      </span>
      <Dot />
      <span>
        照片 <b className="font-semibold text-foreground tabular-nums">{photoCount}</b> 张
      </span>
      <Dot />
      <span>
        报告主题 <b className="font-semibold text-foreground">{detail.theme}</b>
      </span>
    </div>
  )
}

function PhotoGrid({ detail }: { detail: VisitDetail }) {
  if (detail.photos.length === 0) return null
  const missing = detail.photos.filter((photo) => !photo.exists).length
  const allMissing = missing === detail.photos.length

  return (
    <section className="visit-photos mt-9 print:mt-6">
      <h2 className="text-[21px] font-semibold tracking-[-0.01em]">现场照片</h2>
      <p className="mt-1 text-[13px] text-muted-foreground">
        {detail.photos.length} 张
        {missing > 0 && !allMissing ? (
          <>
            <span aria-hidden="true" className="mx-1.5 inline-block size-1 shrink-0 rounded-full bg-muted-foreground/40" />
            {missing} 张文件未随库导出，按占位标注
          </>
        ) : null}
      </p>
      {allMissing ? (
        // 全部文件缺失时不铺占位卡（30 张会拉出 2000px 占位墙），合并成一行诚实说明
        <Card
          size="sm"
          className="mt-3 flex-row items-center gap-2 border border-dashed border-border bg-muted/40 px-4 py-3 text-xs leading-5 text-muted-foreground shadow-none ring-0"
        >
          <ImageOff className="size-4 shrink-0" aria-hidden="true" />
          <span>照片文件未随库导出，无法展示原图。</span>
        </Card>
      ) : (
      <div className="visit-photo-grid mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {detail.photos.map((photo, index) => (
          <figure key={photo.id} className="visit-photo flex min-w-0 flex-col gap-1.5">
            {photo.exists ? (
              // 现场照片是原图直出，尺寸不固定，用 object-cover 裁到统一比例
              // eslint-disable-next-line @next/next/no-img-element -- 文件由本地数据卷提供，不经 next/image 优化
              <img
                src={photo.src}
                alt={photo.caption || `现场照片 ${index + 1}`}
                loading="lazy"
                className="aspect-[4/3] w-full rounded-md border border-border object-cover"
              />
            ) : (
              <Card
                size="sm"
                className="aspect-[4/3] w-full items-center justify-center gap-1 border border-dashed border-border bg-muted/40 py-0 text-muted-foreground shadow-none ring-0"
              >
                <ImageOff className="size-4" aria-hidden="true" />
                <span className="text-xs tabular-nums">第 {index + 1} 张</span>
              </Card>
            )}
            <figcaption className="truncate text-xs leading-4 text-muted-foreground" title={photo.caption}>
              {photo.caption || `第 ${index + 1} 张`}
              {photo.exists ? null : (
                <span className="text-muted-foreground/70">
                  <span aria-hidden="true" className="mx-1.5 inline-block size-1 shrink-0 rounded-full bg-muted-foreground/40" />
                  文件缺失
                </span>
              )}
            </figcaption>
          </figure>
        ))}
      </div>
      )}
    </section>
  )
}

export function VisitArticle({ detail }: { detail: VisitDetail }) {
  const photoCount = detail.photos.length

  return (
    <article className="visit-article mx-auto flex w-full max-w-3xl flex-col">
      <Breadcrumb className="print:hidden">
        <BreadcrumbList className="gap-1.5 text-xs">
          <BreadcrumbItem>
            <BreadcrumbLink href="/">采购中心</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink href="/ledger/suppliers">供应商管理</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink href="/ledger/suppliers/visits" aria-current="page">
              考察报告
            </BreadcrumbLink>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="mt-4 flex flex-wrap items-center gap-2 print:hidden">
        <div className="ml-auto flex w-full gap-2 sm:w-auto">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 sm:flex-none"
            render={<Link href="/ledger/suppliers/visits" />}
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            返回列表
          </Button>
          <PrintButton className="flex-1 sm:flex-none" />
        </div>
      </div>

      <h1 className="mt-3 text-[28px] leading-[36px] font-bold tracking-[-0.025em] text-balance md:text-[40px] md:leading-[48px]">
        {detail.supplier}
      </h1>
      <p className="mt-3.5 text-[15px] leading-6 text-muted-foreground text-pretty md:text-[17px] md:leading-[27px]">
        {detail.theme}
      </p>

      <Byline detail={detail} photoCount={photoCount} />

      <div className="visit-body pt-6">
        {detail.body.map((block, index) =>
          block.kind === "h3" ? (
            <h2
              key={`${block.kind}-${index}`}
              className="relative mt-[30px] mb-3 pl-[15px] text-[18px] leading-[26px] font-semibold tracking-[-0.01em] first:mt-0 before:absolute before:top-1 before:bottom-1 before:left-0 before:w-[3px] before:rounded-[2px] before:bg-info before:content-[''] print:before:bg-muted-foreground/50 md:text-[21px] md:leading-[29px]"
            >
              {block.text}
            </h2>
          ) : (
            <p
              key={`${block.kind}-${index}`}
              className="mb-[18px] text-[15px] leading-[26px] text-pretty md:text-[16px] md:leading-[28px]"
            >
              {block.text}
            </p>
          )
        )}
      </div>

      <PhotoGrid detail={detail} />

      {detail.others.length > 0 ? (
      <section className="mt-10 flex flex-col gap-3 border-t border-border pt-5 print:hidden">
        <h2 className="text-[17px] font-semibold">同供应商的其他考察</h2>
        {
          <div className="flex flex-col gap-1">
            {detail.others.map((other) => (
              <Item
                key={other.id}
                size="sm"
                render={<Link href={`/ledger/suppliers/visits/${other.id}`} />}
                className="w-full"
              >
                <ItemContent className="min-w-0">
                  <ItemTitle className="truncate text-[13px]">{other.theme}</ItemTitle>
                  <ItemDescription className="truncate text-xs tabular-nums">
                    {other.visitDate || "未记录日期"}
                  </ItemDescription>
                </ItemContent>
              </Item>
            ))}
          </div>
        }
      </section>
      ) : null}
    </article>
  )
}
