"use client"

import { Users } from "lucide-react"

import { UsageDonut } from "@/components/blocks/chart-27/components/usage-donut"
import type { Breakdown } from "@/components/blocks/chart-27/components/breakdown"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { Progress } from "@/components/reui/progress"
import type { SupplierCoverage } from "@/lib/supplier-data"

/**
 * 模块 1：定点供应商档案覆盖。
 *
 * 环形图复用已装的 chart-27 `usage-donut`（单环、无工具栏无图例，中心读数
 * 由 center 传入「7% / 有资质」），右侧三条覆盖条，底部一句「定点 ≠ 有档案」。
 * 数据全部来自 getSupplierCoverage()，不写死。
 */
export function SupplierCoveragePanel({ data }: { data: SupplierCoverage }) {
  const share = data.designated ? data.designatedWithCert / data.designated : 0
  const percent = Math.round(share * 1000) / 10
  const withoutCert = data.designated - data.designatedWithCert

  const breakdown: Breakdown = {
    total: data.designated,
    totalBefore: null,
    slices: [
      {
        key: "withCert",
        label: "有资质",
        short: "有资质",
        name: "有资质",
        color: "var(--info)",
        visitors: data.designatedWithCert,
        previous: null,
        share,
        ofAll: share,
        change: null,
        drill: null,
      },
      {
        key: "withoutCert",
        label: "无资质",
        short: "无资质",
        name: "无资质",
        color: "var(--muted)",
        visitors: withoutCert,
        previous: null,
        share: 1 - share,
        ofAll: 1 - share,
        change: null,
        drill: null,
      },
    ],
  }

  const rows = [
    {
      label: "地址完整",
      value: `${data.designatedWithAddress} / ${data.designated}`,
      percent: data.designated ? (data.designatedWithAddress / data.designated) * 100 : 0,
    },
    {
      label: "联系人完整",
      value: `${data.designatedWithContact} / ${data.designated}`,
      percent: data.designated ? (data.designatedWithContact / data.designated) * 100 : 0,
    },
    {
      label: "有考察记录",
      value: `${data.designatedWithVisit} 家`,
      percent: data.designated ? (data.designatedWithVisit / data.designated) * 100 : 0,
    },
  ]

  return (
    <Frame className="w-full">
      <FrameHeader className="flex-row items-center gap-2.5">
        <IconTile size="sm" aria-hidden="true">
          <Users />
        </IconTile>
        <div className="flex min-w-0 flex-col gap-px">
          <FrameTitle>定点供应商档案覆盖</FrameTitle>
          <FrameDescription className="text-xs">
            定点 {data.designated} 家里，有资质 {data.designatedWithCert} 家、有考察{" "}
            {data.designatedWithVisit} 家
          </FrameDescription>
        </div>
      </FrameHeader>
      <FramePanel className="grid gap-4 px-4 py-4 @xl:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
        <div className="relative mx-auto h-52 w-full max-w-60">
          <UsageDonut
            breakdown={breakdown}
            scene="supplier-coverage"
            direction={0}
            focus={null}
            onFocusChange={() => {}}
            compare={false}
            title="有资质"
            label="定点供应商里有多少家有资质"
            unit="家"
            compactTotal={false}
            center={{ title: "有资质", value: `${percent}%`, caption: `${data.designatedWithCert} / ${data.designated} 家` }}
          />
        </div>

        <div className="flex flex-col justify-center gap-4">
          {rows.map((row) => (
            <div key={row.label} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="text-muted-foreground">{row.label}</span>
                <span className="tabular-nums">{row.value}</span>
              </div>
              <div className="bg-muted h-1 w-full overflow-hidden rounded-md">
                <Progress
                  value={row.percent}
                  aria-label={row.label}
                  className="bg-info h-full rounded-md"
                />
              </div>
            </div>
          ))}
        </div>
      </FramePanel>
      <FrameFooter>
        {/* 单块文本：FrameFooter 是 flex 容器，散落的文本节点会各自成项，
            句号会被挤到单独一行。 */}
        <p className="text-xs leading-5 text-muted-foreground">
          这 {data.designated} 家的地址与联系人基本都全，但资质{" "}
          {data.designatedWithCert} 家、考察 {data.designatedWithVisit} 家 ——{" "}
          <span className="font-medium text-foreground">定点 ≠ 有档案</span>。
        </p>
      </FrameFooter>
    </Frame>
  )
}
