"use client"

import { useMemo, useState } from "react"
import { SearchIcon, TriangleAlertIcon, XIcon } from "lucide-react"

import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "cn"

import type { QualityDetail } from "@/lib/quality-data"
import {
  checkBadge,
  toSampleGroups,
  type QualityCheck,
  type SampleGroup,
} from "./data"

// 检测明细：口径照老版采购中心的单批详情页 —— 一张「样品 × 检测项」矩阵，
// 第二行是标准值，超标的格子标红打 ✗，样品编号列横向滚动时固定在左边。
// 样品几十个也就是几十行，表头吸顶、表体自己滚，不用翻页。
// 窄屏（< md）改成一屏一个样品的折叠卡，同老版的手机版式。

const matrixHead =
  "sticky top-0 z-20 bg-card text-xs font-medium text-muted-foreground"
const matrixSticky =
  "sticky left-0 z-10 bg-card whitespace-nowrap text-xs font-medium"

/** 超标样品在图里的底色：只做底色提示，红字仍落在具体格子上。 */
const FAIL_ROW = "bg-destructive/5"

function CheckRow({ check }: { check: QualityCheck }) {
  const badge = checkBadge(check.status)

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-xs font-medium text-foreground">
          {check.name}
        </span>
        <span className="truncate text-xs text-muted-foreground tabular-nums">
          标准 {check.standard}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="text-xs text-muted-foreground tabular-nums">
          {check.value || "—"}
        </span>
        <Badge variant={badge.variant}>{badge.label}</Badge>
      </div>
    </div>
  )
}

/** 窄屏：一个样品一条折叠卡，展开是它的逐项实测值。 */
function SampleCards({ samples }: { samples: SampleGroup[] }) {
  return (
    <div className="flex flex-col gap-2 md:hidden">
      {samples.map((sample) => {
        const measured = sample.checks.filter(
          (check) => check.value !== ""
        ).length
        const pass = sample.checks.filter(
          (check) => check.status === "pass"
        ).length
        const undecided = sample.checks.filter(
          (check) => check.status === "undecided"
        ).length
        const judged = measured - undecided
        return (
          <Collapsible
            key={sample.id}
            defaultOpen={sample.status === "failed"}
            className="group/collapsible"
          >
            <CollapsibleTrigger
              type="button"
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left hover:bg-muted/40"
              aria-label={`展开 ${sample.title} 的检测项`}
            >
              <span className="min-w-0 flex-1 truncate text-xs font-semibold tabular-nums">
                {sample.title}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {measured === 0
                  ? "未出结果"
                  : `${pass}/${judged} 合格${
                      undecided ? ` · ${undecided} 项未判定` : ""
                    }`}
              </span>
              {sample.failures.length > 0 ? (
                <Badge variant="destructive-light">
                  <TriangleAlertIcon aria-hidden="true" />
                  {sample.failures.length} 项超标
                </Badge>
              ) : null}
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="space-y-2.5 px-3 pt-1 pb-3">
                {sample.checks.map((check) => (
                  <CheckRow key={check.id} check={check} />
                ))}
              </div>
            </CollapsibleContent>
          </Collapsible>
        )
      })}
    </div>
  )
}

export function QualityMatrix({ detail }: { detail: QualityDetail }) {
  const samples = useMemo(() => toSampleGroups(detail), [detail])
  const [query, setQuery] = useState("")
  const [onlyFailed, setOnlyFailed] = useState(false)

  const failedCount = samples.filter(
    (sample) => sample.status === "failed"
  ).length
  const showToolbar = samples.length >= 10 || failedCount > 0

  const visible = samples.filter((sample) => {
    if (onlyFailed && sample.status !== "failed") return false
    if (!query) return true
    return sample.title.toLowerCase().includes(query.trim().toLowerCase())
  })

  return (
    <Frame stacked spacing="sm" className="w-full">
      <FrameHeader>
        <div className="flex min-w-0 flex-col gap-0.5">
          <FrameTitle>检测明细</FrameTitle>
          <FrameDescription className="hidden truncate sm:block">
            {detail.spec ? `规格 ${detail.spec} · ` : ""}
            {samples.length} 个样品 · {detail.items.length} 个检测项
            {failedCount > 0 ? ` · ${failedCount} 个样品有超标` : ""}
          </FrameDescription>
        </div>
      </FrameHeader>

      <FramePanel className="p-0! shadow-none!">
        {/* 工具条单独一行：标题留在卡头，筛选贴着表头，窄屏也挤不着标题 */}
        {showToolbar && samples.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 px-3 pt-2.5 pb-2">
            <InputGroup className="min-w-0 flex-1 sm:w-[180px] sm:flex-none">
              <InputGroupAddon align="inline-start">
                <SearchIcon
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              </InputGroupAddon>
              <InputGroupInput
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="找样品号"
                aria-label="按样品编号筛选"
              />
              {query ? (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label="清除筛选"
                    onClick={() => setQuery("")}
                  >
                    <XIcon className="size-4" aria-hidden="true" />
                  </InputGroupButton>
                </InputGroupAddon>
              ) : null}
            </InputGroup>

            {failedCount > 0 ? (
              <Button
                type="button"
                size="sm"
                variant={onlyFailed ? "secondary" : "outline"}
                aria-pressed={onlyFailed}
                onClick={() => setOnlyFailed((current) => !current)}
              >
                <TriangleAlertIcon className="size-4" aria-hidden="true" />
                只看超标 {failedCount}
              </Button>
            ) : null}
          </div>
        ) : null}

        {samples.length === 0 ? (
          <p className="py-8 text-center text-xs text-muted-foreground">
            这条委托在桥上没有样品记录。
          </p>
        ) : (
          <>
            {/* 宽屏：样品 × 检测项矩阵，表头吸顶、样品列固定 */}
            <div className="hidden max-h-[70vh] overflow-auto md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className={cn(matrixHead, matrixSticky, "z-30")}>
                      样品编号
                    </TableHead>
                    {detail.items.map((item) => (
                      <TableHead
                        key={item.name}
                        className={cn(
                          matrixHead,
                          "text-center whitespace-nowrap"
                        )}
                      >
                        {item.name}
                      </TableHead>
                    ))}
                  </TableRow>
                  <TableRow>
                    <TableCell
                      className={cn(
                        matrixSticky,
                        "font-normal text-muted-foreground"
                      )}
                    >
                      标准值
                    </TableCell>
                    {detail.items.map((item) => (
                      <TableCell
                        key={item.name}
                        className="text-center text-xs whitespace-nowrap text-muted-foreground tabular-nums"
                      >
                        {item.standard || "—"}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((sample) => (
                    <TableRow
                      key={sample.id}
                      className={cn(sample.status === "failed" && FAIL_ROW)}
                    >
                      <TableCell
                        className={cn(
                          matrixSticky,
                          "font-semibold tabular-nums"
                        )}
                      >
                        {sample.title}
                      </TableCell>
                      {sample.checks.map((check) => (
                        <TableCell
                          key={check.id}
                          className={cn(
                            "text-center text-xs whitespace-nowrap tabular-nums",
                            check.status === "fail" &&
                              "font-semibold text-destructive",
                            check.status === "undecided" &&
                              "text-muted-foreground"
                          )}
                        >
                          {check.value || "—"}
                          {check.status === "fail" ? (
                            <span className="ml-0.5 text-[10px]">✗</span>
                          ) : null}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                  {visible.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={detail.items.length + 1}
                        className="py-8 text-center text-xs text-muted-foreground"
                      >
                        没有符合筛选条件的样品。
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </div>

            {/* 窄屏：一屏一个样品的折叠卡 */}
            <SampleCards samples={visible} />
          </>
        )}
      </FramePanel>
    </Frame>
  )
}
