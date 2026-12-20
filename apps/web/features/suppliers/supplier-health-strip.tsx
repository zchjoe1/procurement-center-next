"use client"

import { useState, type ReactNode } from "react"
import { ChevronDown } from "lucide-react"

import { Badge } from "@/components/reui/badge"
import { Frame, FramePanel } from "@/components/reui/frame"
import { Button } from "@/components/ui/button"
import { cn } from "cn"

import type { SupplierCoverage, SupplierStats } from "@/lib/supplier-data"

/**
 * 档案健康度条带：把原「定点供应商档案覆盖」「资料待完善」两张面板收成一行，
 * 点「展开明细」再看原面板（children）。桌面显示环 + 指标 + 提示 + 按钮；
 * 窄屏（< @2xl）收成一行摘要。
 */
export function SupplierHealthStrip({
  data,
  stats,
  children,
}: {
  data: SupplierCoverage
  stats: SupplierStats
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const share = data.designated ? data.designatedWithCert / data.designated : 0
  const percent = Math.round(share * 100)
  const validCerts = stats.certDocs - stats.certExpired

  const metrics = [
    { label: "地址完整", value: `${data.designatedWithAddress} / ${data.designated}` },
    { label: "联系人完整", value: `${data.designatedWithContact} / ${data.designated}` },
    { label: "有考察记录", value: `${data.designatedWithVisit} / ${data.designated}` },
    { label: "有效资质", value: `${validCerts} 张 · 过期 ${stats.certExpired}` },
  ]

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Frame dense className="w-full">
        <FramePanel className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          {/* 桌面：环 + 标题 + 指标 + 提示 */}
          <div className="hidden min-w-0 flex-1 items-center gap-4 @2xl:flex">
            <HealthRing percent={percent} share={share} />
            <div className="min-w-0">
              <div className="text-sm font-semibold">档案健康度</div>
              <div className="text-muted-foreground mt-0.5 text-xs">
                定点 {data.designated} 家里有资质的占比
              </div>
            </div>
            <span
              aria-hidden="true"
              className="bg-border hidden h-8 w-px shrink-0 @4xl:block"
            />
            <dl className="hidden min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-2 @4xl:flex">
              {metrics.map((item) => (
                <div key={item.label} className="min-w-0">
                  <dt className="text-muted-foreground text-xs">{item.label}</dt>
                  <dd className="mt-0.5 text-sm font-semibold tabular-nums">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* 窄屏：一行摘要 */}
          <div className="flex min-w-0 flex-1 items-center gap-2 text-sm @2xl:hidden">
            <span className="shrink-0 font-semibold">档案健康度</span>
            <span className="text-muted-foreground truncate text-xs tabular-nums">
              定点 {data.designated} 家 · 有资质 {percent}%
            </span>
          </div>

          <Badge
            variant="warning-outline"
            className="hidden shrink-0 @2xl:inline-flex"
          >
            {data.nameOnly} 家仅有名称
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={open}
            aria-controls="supplier-health-details"
            onClick={() => setOpen((value) => !value)}
            className="ml-auto shrink-0"
          >
            <span className="@2xl:hidden">{open ? "收起" : "展开"}</span>
            <span className="hidden @2xl:inline">{open ? "收起明细" : "展开明细"}</span>
            <ChevronDown
              aria-hidden="true"
              className={cn("transition-transform", open && "rotate-180")}
            />
          </Button>
        </FramePanel>
      </Frame>

      {open ? (
        <div id="supplier-health-details" className="min-w-0">
          {children}
        </div>
      ) : null}
    </div>
  )
}

/** 40px 方形进度环（全站直角模式，环内读数）。 */
function HealthRing({ percent, share }: { percent: number; share: number }) {
  const size = 40
  const inset = 3
  const side = size - inset * 2
  const perimeter = side * 4
  const dash = Math.round(Math.min(1, Math.max(0, share)) * perimeter * 10) / 10
  return (
    <svg
      role="img"
      aria-label={`定点供应商有资质占比 ${percent}%`}
      viewBox={`0 0 ${size} ${size}`}
      className="size-10 shrink-0"
    >
      <rect
        x={inset}
        y={inset}
        width={side}
        height={side}
        fill="none"
        stroke="var(--border)"
        strokeWidth={6}
      />
      <rect
        x={inset}
        y={inset}
        width={side}
        height={side}
        fill="none"
        stroke="var(--info)"
        strokeWidth={6}
        strokeDasharray={`${dash} ${perimeter}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        x={size / 2}
        y={size / 2 + 3.5}
        textAnchor="middle"
        fontSize="10"
        fontWeight="600"
        fill="currentColor"
      >
        {percent}%
      </text>
    </svg>
  )
}
