"use client"

import {
  BoxesIcon,
  ClipboardListIcon,
  CircleDotIcon,
  ListChecksIcon,
} from "lucide-react"

import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"

import { Separator } from "@/components/ui/separator"

import type { MaterialStandard, QualityDetail } from "@/lib/quality-data"
import { EditableDetailRow } from "./editable-detail-row"

// 右栏两张卡，位置与内容照老版采购中心的单批详情页：
//   「检测信息」—— 样品总数 / 检测项数 / LIMS 状态 / 检测备注
//   「参照标准」—— 该物料在标准知识库里匹配到的执行标准，匹配不到就如实说没有
// 版式沿用 solution-agents-3 右侧那块 Run Settings 的行结构（只读态）。

function DetailValue({
  icon,
  children,
}: {
  icon: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <span className="flex min-h-8 min-w-0 items-center gap-2 text-sm font-medium text-foreground">
      <span className="flex shrink-0 items-center text-muted-foreground">
        {icon}
      </span>
      <span className="min-w-0 truncate">{children}</span>
    </span>
  )
}

export function QualityInfo({
  detail,
  standard,
}: {
  detail: QualityDetail
  standard: MaterialStandard | null
}) {
  const facts = [
    {
      label: "样品总数",
      icon: <ClipboardListIcon className="size-4" aria-hidden="true" />,
      value: `${detail.sampleIds.length} 个`,
    },
    {
      label: "检测项数",
      icon: <ListChecksIcon className="size-4" aria-hidden="true" />,
      value: `${detail.items.length} 项`,
    },
    {
      label: "LIMS 状态",
      icon: <CircleDotIcon className="size-4" aria-hidden="true" />,
      value: detail.status,
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <Frame stacked spacing="sm" className="group w-full">
        <FrameHeader>
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>检测信息</FrameTitle>
            <FrameDescription className="hidden truncate sm:block">
              这批样品的送检与判定概况。
            </FrameDescription>
          </div>
        </FrameHeader>

        <FramePanel className="p-0">
          {facts.map((fact) => (
            <div key={fact.label}>
              <EditableDetailRow
                label={fact.label}
                display={
                  <DetailValue icon={fact.icon}>
                    {fact.value || "—"}
                  </DetailValue>
                }
              />
              <Separator />
            </div>
          ))}

          <EditableDetailRow
            label="检测备注"
            align="start"
            display={
              <span className="flex min-h-8 min-w-0 items-start gap-2 text-sm font-medium text-foreground">
                <span className="min-w-0 leading-relaxed whitespace-pre-wrap">
                  {detail.remark || "—"}
                </span>
              </span>
            }
          />
        </FramePanel>
      </Frame>

      <Frame stacked spacing="sm" className="group w-full">
        <FrameHeader>
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>参照标准</FrameTitle>
            <FrameDescription className="hidden truncate sm:block">
              标准知识库里与「{detail.sampleName || "该物料"}」匹配的执行标准。
            </FrameDescription>
          </div>
        </FrameHeader>

        <FramePanel className="p-0">
          {standard ? (
            <>
              <EditableDetailRow
                label="标准编号"
                display={
                  <DetailValue
                    icon={<BoxesIcon className="size-4" aria-hidden="true" />}
                  >
                    {standard.standardNo}
                  </DetailValue>
                }
              />
              <Separator />
              <EditableDetailRow
                label="材料名称"
                display={
                  <DetailValue icon={null}>{standard.materialName}</DetailValue>
                }
              />
            </>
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
