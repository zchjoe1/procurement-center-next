"use client"

// ReUI Data Grid reads live TanStack table instances; opt out of React Compiler.
"use no memo"

import { useMemo, useState } from "react"
import { FlaskConical, SearchIcon, TriangleAlertIcon, XIcon } from "lucide-react"

import { Badge } from "@/components/reui/badge"
import {
  DataGrid,
  dataGridFeatures,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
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
import { cn } from "cn"
import { useTable, type ColumnDef } from "@tanstack/react-table"

import type { QualityDetail } from "@/lib/quality-data"
import {
  checkBadge,
  toSampleGroups,
  type QualityCheck,
  type SampleGroup,
} from "./data"
import {
  filterSampleGroups,
  MATRIX_ITEM_WIDTH,
  MATRIX_SAMPLE_WIDTH,
  matrixGridMinWidth,
  matrixToolbarState,
  qualityMatrixHeaders,
} from "./quality-grid-model"

// 检测明细：口径照老版采购中心的单批详情页 —— 一张「样品 × 检测项」矩阵，
// 第二行是标准值，超标的格子标红打 ✗，样品编号列横向滚动时固定在左边。
// ReUI Data Grid 承载双行表头、固定列、吸顶表头和单元格样式；窄屏仍是折叠卡。

/** 超标样品在图里的底色（按 row id 前缀给整行铺色，固定在左侧的列也一样）。 */
const FAIL_ROW = "[&[data-row-id^=failed-]>td]:bg-destructive/5!"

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
    <div className="flex flex-col divide-y divide-border md:hidden">
      {samples.map((sample, index) => {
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
            defaultOpen={index === 0}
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
              <div className="border-t border-border divide-y divide-border px-3 pt-1 pb-2">
                {sample.checks.map((check) => (
                  <div key={check.id} className="py-2">
                    <CheckRow check={check} />
                  </div>
                ))}
              </div>
            </CollapsibleContent>
          </Collapsible>
        )
      })}
    </div>
  )
}

function MatrixValue({ check }: { check: QualityCheck | undefined }) {
  if (!check) return <span className="text-muted-foreground">—</span>
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center gap-0.5",
        check.status === "fail" && "font-semibold text-destructive",
        check.status === "undecided" && "text-muted-foreground"
      )}
    >
      {check.value || "—"}
      {check.status === "fail" ? <span className="text-[10px]">✗</span> : null}
    </span>
  )
}

export function QualityMatrix({ detail }: { detail: QualityDetail }) {
  const samples = useMemo(() => toSampleGroups(detail), [detail])
  const headers = useMemo(() => qualityMatrixHeaders(detail), [detail])
  const minWidth = useMemo(() => matrixGridMinWidth(headers), [headers])
  const [query, setQuery] = useState("")
  const [onlyFailed, setOnlyFailed] = useState(false)

  const { failedCount, showToolbar } = matrixToolbarState(samples)
  const visible = useMemo(
    () => filterSampleGroups(samples, query, onlyFailed),
    [onlyFailed, query, samples]
  )

  const columns = useMemo<ColumnDef<DataGridFeatures, SampleGroup>[]>(() => {
    const sampleColumn: ColumnDef<DataGridFeatures, SampleGroup> = {
      id: "sample",
      accessorFn: (row) => row.title,
      header: () => (
        <span className="block text-left text-xs font-normal text-muted-foreground">
          标准值
        </span>
      ),
      cell: ({ row }) => (
        <span className="block font-semibold whitespace-nowrap tabular-nums">
          {row.original.title}
        </span>
      ),
      size: MATRIX_SAMPLE_WIDTH,
      minSize: MATRIX_SAMPLE_WIDTH,
      enableSorting: false,
      meta: {
        headerClassName: "bg-card! text-left text-xs font-normal",
        cellClassName: "bg-card! whitespace-nowrap",
      },
    }

    return [
      {
        id: "group-sample",
        header: () => (
          <span className="block text-left text-xs font-medium whitespace-nowrap text-muted-foreground">
            样品编号
          </span>
        ),
        enableSorting: false,
        size: MATRIX_SAMPLE_WIDTH,
        meta: { headerClassName: "bg-card! text-left" },
        columns: [sampleColumn],
      },
      ...headers.map((item): ColumnDef<DataGridFeatures, SampleGroup> => ({
        id: `group-${item.key}`,
        header: () => (
          <span className="block text-center text-xs font-medium whitespace-nowrap text-muted-foreground">
            {item.name}
          </span>
        ),
        enableSorting: false,
        size: MATRIX_ITEM_WIDTH,
        meta: {
          headerClassName: "bg-card! text-center whitespace-nowrap",
        },
        columns: [
          {
            id: item.key,
            accessorFn: (row) => row.checks[item.index]?.value ?? "",
            header: () => (
              <span className="block text-center text-xs font-normal whitespace-nowrap text-muted-foreground tabular-nums">
                {item.standard}
              </span>
            ),
            cell: ({ row }) => (
              <MatrixValue check={row.original.checks[item.index]} />
            ),
            size: MATRIX_ITEM_WIDTH,
            minSize: MATRIX_ITEM_WIDTH,
            enableSorting: false,
            meta: {
              headerClassName: "bg-card! text-center whitespace-nowrap",
              cellClassName:
                "text-center text-xs whitespace-nowrap tabular-nums",
            },
          },
        ],
      })),
    ]
  }, [headers])

  const grid = useTable({
    features: dataGridFeatures,
    data: visible,
    columns,
    getRowId: (row) =>
      `${row.status === "failed" ? "failed" : "row"}-${row.id}`,
    enableSorting: false,
    // Every filtered sample shows; the matrix is never split into pages.
    manualPagination: true,
    initialState: {
      columnPinning: { start: ["sample"], end: [] },
    },
  })

  return (
    <Frame stacked spacing="sm" dense className="w-full">
      <FrameHeader>
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile size="sm" aria-hidden="true">
            <FlaskConical />
          </IconTile>
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>检测明细</FrameTitle>
            <FrameDescription className="hidden truncate sm:block">
              {detail.spec ? `规格 ${detail.spec} · ` : ""}
              {samples.length} 个样品 · {detail.items.length} 个检测项
              {failedCount > 0 ? ` · ${failedCount} 个样品有超标` : ""}
            </FrameDescription>
          </div>
        </div>
      </FrameHeader>

      <FramePanel className="p-0! shadow-none!">
        {/* 工具条单独一行：标题留在卡头，筛选贴着表头，窄屏也挤不着标题 */}
        {showToolbar && samples.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 pt-2.5 pb-2">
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
            {/* 宽屏：样品 × 检测项矩阵，表头吸顶、样品列固定；表体自己滚 */}
            <div className="hidden max-h-[70vh] overflow-auto md:block">
              <DataGrid
                table={grid}
                recordCount={visible.length}
                emptyMessage={
                  <span className="text-xs text-muted-foreground">
                    没有符合筛选条件的样品。
                  </span>
                }
                tableLayout={{
                  dense: true,
                  width: "auto",
                  headerBorder: true,
                  rowBorder: true,
                  cellBorder: true,
                  headerSticky: true,
                  headerBackground: false,
                  columnsResizable: false,
                  columnsVisibility: false,
                  columnsMovable: false,
                  columnsPinnable: true,
                  rowsDraggable: false,
                  rowsPinnable: false,
                  cellSelection: false,
                }}
                tableClassNames={{
                  headerSticky: "sticky top-0 z-40 bg-card",
                  bodyRow: `${FAIL_ROW} hover:bg-transparent`,
                  edgeCell: "first:ps-3 last:pe-3",
                }}
              >
                <div style={{ minWidth }}>
                  <DataGridTable />
                </div>
              </DataGrid>
            </div>

            {/* 窄屏：一屏一个样品的折叠卡 */}
            {visible.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground md:hidden">
                没有符合筛选条件的样品。
              </p>
            ) : (
              <SampleCards samples={visible} />
            )}
          </>
        )}
      </FramePanel>
    </Frame>
  )
}
