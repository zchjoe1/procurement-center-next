"use client"

import { useEffect, useRef, useState } from "react"
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist"
import { ChevronDownIcon, ChevronUpIcon, ExternalLinkIcon } from "lucide-react"

import { VerificationSection } from "@/components/blocks/form-6/components/verification-section"
import { Button } from "@/components/ui/button"
import { useIsMobile } from "@/hooks/use-mobile"

/** 从预览 URL 的 name 参数或文件名判断原件类型。 */
function previewKind(url: string, fileName: string): "pdf" | "image" {
  const name = new URL(url, "http://localhost").searchParams.get("name") || fileName
  return /\.pdf$/i.test(name) ? "pdf" : "image"
}

/**
 * 手机端等比适配：原件缩放到卡片宽度内，锁死横向移动。
 * - JPG/PNG：原生 img，宽度 100% 高度自动等比
 * - PDF：pdfjs 渲染指定页为 canvas，按容器宽度等比缩放
 *   （iOS 原生 iframe 会按 A4 原宽显示，超出部分只能左右拖）
 */
function MobileFitPreview({
  url,
  fileName,
  docPage,
}: {
  url: string
  fileName: string
  docPage: number
}) {
  const isMobile = useIsMobile()
  const kind = previewKind(url, fileName)
  const fitPdfUrl = docPage > 0 ? `${url}#page=${docPage}&zoom=page-fit` : `${url}#zoom=page-fit`
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [width, setWidth] = useState(0)
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading")

  useEffect(() => {
    if (!isMobile) return
    const el = containerRef.current
    if (!el) return
    const measure = () => setWidth(el.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [isMobile])

  useEffect(() => {
    if (!isMobile || kind !== "pdf" || width <= 0) return
    let cancelled = false
    let loadingTask: { promise: Promise<PDFDocumentProxy>; destroy: () => Promise<void> } | null = null
    let renderTask: RenderTask | null = null

    void (async () => {
      try {
        const pdfjs = await import("pdfjs-dist")
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"
        // 同源 fetch 带登录 cookie（pdfjs 的 url 模式默认不带凭据）
        const response = await fetch(url)
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        loadingTask = pdfjs.getDocument({ data: await response.arrayBuffer() })
        const doc = await loadingTask.promise
        if (cancelled) return
        const pageNo = Math.min(Math.max(docPage || 1, 1), doc.numPages)
        const page = await doc.getPage(pageNo)
        if (cancelled) return
        const canvas = canvasRef.current
        const ctx = canvas?.getContext("2d")
        if (!canvas || !ctx) throw new Error("canvas unavailable")
        const dpr = Math.min(window.devicePixelRatio || 1, 3)
        const base = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: (width / base.width) * dpr })
        canvas.width = Math.round(viewport.width)
        canvas.height = Math.round(viewport.height)
        canvas.style.width = "100%"
        canvas.style.height = "auto"
        const task = page.render({ canvas, canvasContext: ctx, viewport })
        renderTask = task
        await task.promise
        if (!cancelled) setStatus("ready")
      } catch (error) {
        console.error(
          "原件预览 PDF 渲染失败",
          error instanceof Error ? `${error.name}: ${error.message}\n${error.stack}` : String(error)
        )
        if (!cancelled) setStatus("error")
      } finally {
        if (cancelled && loadingTask) void loadingTask.destroy().catch(() => {})
      }
    })()

    return () => {
      cancelled = true
      try {
        renderTask?.cancel()
      } catch {
        // 渲染取消时可能已结束，忽略
      }
    }
  }, [isMobile, kind, url, docPage, width])

  return (
    <div ref={containerRef} className="w-full overflow-hidden md:hidden">
      {!isMobile ? null : kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={`原件预览：${fileName || "标准原件"}`}
          className="block h-auto w-full rounded-sm border border-border bg-background"
        />
      ) : status === "error" ? (
        // 老浏览器不支持 pdfjs 时退回原生查看器（zoom=page-fit 在 Chrome 生效）
        <iframe
          src={fitPdfUrl}
          title={`原件预览：${fileName || "标准 PDF"} · 第 ${docPage || 1} 页`}
          className="block aspect-[1/1.4] w-full rounded-sm border border-border bg-background"
        />
      ) : (
        <div className="relative rounded-sm border border-border bg-background">
          <canvas
            ref={canvasRef}
            className={`block w-full ${status === "ready" ? "" : "invisible"}`}
          />
          {status !== "ready" ? (
            <div className="absolute inset-0 flex items-center justify-center py-16 text-xs text-muted-foreground">
              原件加载中…
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}

/**
 * 原件预览卡：零依赖，用浏览器原生 iframe 内嵌 /api/standards/file（返回 inline PDF）。
 * 老项目是 PDF.js 内嵌；这里不引新依赖，翻页/缩放交给浏览器查看器。
 * 桌面默认展开、手机默认收起（省屏），与老项目行为一致。
 * 手机端改用等比适配视图，避免原生查看器按原件尺寸显示而左右拖动。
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
            className="hidden aspect-[1/1.4] w-full rounded-sm border border-border bg-background md:block"
          />
          <MobileFitPreview key={previewUrl} url={url} fileName={fileName} docPage={docPage} />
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
