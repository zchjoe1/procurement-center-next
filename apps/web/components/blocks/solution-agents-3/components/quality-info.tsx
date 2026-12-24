"use client"

import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { BookOpen, FlaskConical } from "lucide-react"

import { InfoGrid } from "@/features/standards-detail/info-grid"

import type { MaterialStandard, QualityDetail } from "@/lib/quality-data"
import { qualityFactRows, qualityStandardRows } from "./quality-info-rows"

// 右栏两张卡，位置与内容照老版采购中心的单批详情页：
//   「检测信息」—— 样品总数 / 检测项数 / LIMS 状态 / 检测备注
//   「参照标准」—— 该物料在标准知识库里匹配到的执行标准，匹配不到就如实说没有
// 行内容用与标准详情一致的两列只读 InfoGrid，外框统一单层边框。

export function QualityInfo({
  detail,
  standard,
}: {
  detail: QualityDetail
  standard: MaterialStandard | null
}) {
  const factRows = qualityFactRows(detail)
  const standardRows = qualityStandardRows(standard)

  return (
    <div className="flex flex-col gap-4">
      <Frame stacked spacing="sm" dense className="group w-full">
        <FrameHeader>
          <div className="flex min-w-0 items-center gap-2.5">
            <IconTile size="sm" aria-hidden="true">
              <FlaskConical />
            </IconTile>
            <div className="flex min-w-0 flex-col gap-0.5">
              <FrameTitle>检测信息</FrameTitle>
              <FrameDescription className="hidden truncate sm:block">
                这批样品的送检与判定概况。
              </FrameDescription>
            </div>
          </div>
        </FrameHeader>

        <FramePanel className="p-0">
          <InfoGrid rows={factRows} />
        </FramePanel>
      </Frame>

      <Frame stacked spacing="sm" dense className="group w-full">
        <FrameHeader>
          <div className="flex min-w-0 items-center gap-2.5">
            <IconTile size="sm" aria-hidden="true">
              <BookOpen />
            </IconTile>
            <div className="flex min-w-0 flex-col gap-0.5">
              <FrameTitle>参照标准</FrameTitle>
              <FrameDescription className="hidden truncate sm:block">
                标准知识库里与「{detail.sampleName || "该物料"}」匹配的执行标准。
              </FrameDescription>
            </div>
          </div>
        </FrameHeader>

        <FramePanel className="p-0">
          {standard ? (
            <InfoGrid rows={standardRows} />
          ) : (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">
              未匹配到知识库标准
            </p>
          )}
        </FramePanel>
      </Frame>
    </div>
  )
}
