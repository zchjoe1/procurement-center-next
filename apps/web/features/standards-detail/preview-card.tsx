"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronDownIcon, ChevronUpIcon, ExternalLinkIcon } from "lucide-react"

import { VerificationSection } from "@/components/blocks/form-6/components/verification-section"
import { Button } from "@/components/ui/button"
import { useIsMobile } from "@/hooks/use-mobile"

/**
 * 原件预览卡：零依赖，用浏览器原生 iframe 内嵌 /api/standards/file（返回 inline PDF）。
 * 老项目是 PDF.js 内嵌；这里不引新依赖，翻页/缩放交给浏览器查看器。
 * 桌面默认展开、手机默认收起（省屏），与老项目行为一致。
 */
export function PreviewCard({
  url,
  fileName,
  docPage,
  dense = false,
}: {
  url: string
  fileName: string
  docPage: number
  /** Flush panel inside the frame border (single outer border). */
  dense?: boolean
}) {
  const isMobile = useIsMobile()
  const [open, setOpen] = useState(true)
  const touched = useRef(false)
  // 浏览器原生 PDF 查看器用 #page=N 定位到该标准所在页；未登记页码则从首页开始。
  const previewUrl = docPage > 0 ? `${url}#page=${docPage}` : url

  // useIsMobile SSR 恒 false：hydration 后按真实视口同步一次默认态；
  // 用户手动切过之后不再覆盖（尊重本轮选择）。
  useEffect(() => {
    if (!touched.current) setOpen(!isMobile)
  }, [isMobile])

  return (
    <VerificationSection
      title="原件预览"
      description={fileName || "PDF 原件"}
      dense={dense}
      action={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            touched.current = true
            setOpen((v) => !v)
          }}
          aria-expanded={open}
        >
          {open ? (
            <ChevronUpIcon aria-hidden="true" />
          ) : (
            <ChevronDownIcon aria-hidden="true" />
          )}
          {open ? "收起" : "展开"}
        </Button>
      }
    >
      {open ? (
        <div className="border-border bg-muted/30 p-2">
          <iframe
            src={previewUrl}
            title={`原件预览：${fileName || "标准 PDF"} · 第 ${docPage || 1} 页`}
            className="aspect-[1/1.4] w-full rounded-sm border border-border bg-background"
          />
          <div className="pt-2 text-center">
            <Button
              size="sm"
              variant="outline"
              nativeButton={false}
              render={<a href={previewUrl} target="_blank" rel="noreferrer" />}
            >
              <ExternalLinkIcon aria-hidden="true" />
              全屏查看
            </Button>
          </div>
        </div>
      ) : null}
    </VerificationSection>
  )
}
