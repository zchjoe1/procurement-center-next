"use client";

import { useMemo, useState } from "react"
import { ShieldCheck } from "lucide-react"
import {
  useTable,
  type ColumnDef,
  type PaginationState,
} from "@tanstack/react-table"

import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert"
import { Badge } from "@/components/reui/badge"
import {
  DataGrid,
  dataGridFeatures,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import type { CertRow, SupplierCertData } from "@/lib/supplier-certs"

/** 状态标签：颜色走 ReUI Badge 变体，不新造色。 */
function StatusBadge({ row }: { row: CertRow }) {
  if (row.status === "expired") {
    return <Badge variant="destructive-light">已过期 {Math.abs(row.daysLeft ?? 0)} 天</Badge>
  }
  if (row.status === "due") {
    return (
      <Badge variant="warning-light">
        {row.daysLeft === 0 ? "今天到期" : `${row.daysLeft} 天后到期`}
      </Badge>
    )
  }
  if (row.status === "noExpiry") {
    return <Badge variant="outline">无到期日</Badge>
  }
  return <Badge variant="success-light">有效</Badge>
}

function createColumns(): ColumnDef<DataGridFeatures, CertRow>[] {
  return [
    {
      id: "supplier",
      accessorKey: "supplier",
      header: "供应商",
      cell: ({ row }) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-[13px]">{row.original.supplier}</span>
          {row.original.designated ? (
            <span className="text-xs text-muted-foreground">{row.original.designated}</span>
          ) : null}
        </div>
      ),
      size: 240,
    },
    {
      id: "type",
      accessorKey: "type",
      header: "证件类型",
      cell: ({ row }) => row.original.type || "—",
      size: 160,
    },
    {
      id: "name",
      accessorKey: "name",
      header: "证件名称",
      cell: ({ row }) => (
        <span className="block truncate" title={row.original.name}>
          {row.original.name}
        </span>
      ),
      size: 220,
    },
    {
      id: "certNo",
      accessorKey: "certNo",
      header: "证号",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.original.certNo ?? "—"}
        </span>
      ),
      size: 200,
    },
    {
      id: "expiry",
      accessorKey: "expiryDate",
      header: "到期日",
      cell: ({ row }) => (
        <span className="tabular-nums">{row.original.expiryDate || "—"}</span>
      ),
      size: 120,
    },
    {
      id: "status",
      accessorKey: "status",
      header: "状态",
      cell: ({ row }) => <StatusBadge row={row.original} />,
      size: 140,
    },
  ]
}

export function SupplierCertView({ data }: { data: SupplierCertData }) {
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 25,
  })
  const columns = useMemo(() => createColumns(), [])
  const table = useTable({
    features: dataGridFeatures,
    data: data.rows,
    columns,
    getRowId: (row) => String(row.id),
    state: { pagination },
    onPaginationChange: setPagination,
  })

  return (
    <div className="flex flex-col gap-3">
      <div className="min-w-0">
        <h1 className="sr-only">资质管理</h1>
      </div>

      {data.expired + data.due > 0 ? (
        <Alert variant="warning">
          <AlertTitle className="line-clamp-none">
            {data.expired} 条证件已过期、{data.due} 条 30 天内到期
          </AlertTitle>
          <AlertDescription>
            已过期的证件在供应商资质上不再有效，续期后请替换旧证件；列表按「过期越久越靠前」排序。
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "有效", value: data.total - data.expired },
          { label: "已过期", value: data.expired },
          { label: "30 天内到期", value: data.due },
          { label: "无到期日", value: data.noExpiry },
        ].map((item) => (
          <Frame key={item.label}>
            <FramePanel className="px-3 py-2.5">
              <div className="text-xs text-muted-foreground">{item.label}</div>
              <div className="mt-1 text-[22px] leading-7 font-semibold tabular-nums">
                {item.value}
              </div>
            </FramePanel>
          </Frame>
        ))}
      </div>

      {/* FrameDescription 被全站副标题规则隐藏，口径注单独一行才看得见。 */}
      <p className="text-xs text-muted-foreground tabular-nums">
        口径：只算未被替代的证件，共 {data.total} 张，其中已过期 {data.expired} 张；无到期日的{" "}
        {data.noExpiry} 张按有效计。
      </p>

      <DataGrid table={table} recordCount={data.rows.length}>
        <Frame>
          <FrameHeader>
            <div className="flex items-center gap-2.5">
              <IconTile size="sm">
                <ShieldCheck />
              </IconTile>
              <div className="min-w-0">
                <FrameTitle>供应商资质证件</FrameTitle>
                <FrameDescription className="text-xs">
                  只统计未被替代的 cert 证件，涉及 {data.suppliers} 家供应商；调查评价表不在本页
                </FrameDescription>
              </div>
            </div>
          </FrameHeader>
          <FramePanel className="p-0">
            {data.rows.length === 0 ? (
              <Empty className="py-16">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ShieldCheck />
                  </EmptyMedia>
                  <EmptyTitle>还没有资质证件</EmptyTitle>
                  <EmptyDescription>
                    在供应商档案里上传营业执照、ISO 证书等资质后，这里会列出到期情况。
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <DataGridScrollArea>
                <DataGridTable />
              </DataGridScrollArea>
            )}
          </FramePanel>
          {data.rows.length > 0 ? (
            <FrameFooter>
              <DataGridPagination
                sizes={[10, 25, 50]}
                moreLimit={3}
                info="{from} - {to} / {count} 条证件"
              />
            </FrameFooter>
          ) : null}
        </Frame>
      </DataGrid>
    </div>
  )
}
