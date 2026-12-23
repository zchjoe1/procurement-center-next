"use client"

// 手机端单据明细卡片：与库存卡同款外壳（Card + 浅灰数据面板 + 直角令牌），
// 承接窄屏表格放不下的合同/发票字段；桌面仍由 DataGrid 渲染。
import type { ReactNode } from "react"

import { Badge, type BadgeProps } from "@/components/reui/badge"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

import type { ContractRow, InvoiceRow } from "@/lib/ledger-data"

import { formatYuan } from "./ledger-columns"

type Tab = "contract" | "invoice"
type AnyRow = ContractRow | InvoiceRow

const CONTRACT_VARIANT: Record<string, BadgeProps["variant"]> = {
  "3": "success-light",
  "2": "warning-light",
  "1": "info-light",
}
const INVOICE_VARIANT: Record<string, BadgeProps["variant"]> = {
  "3": "success-light",
  "2": "warning-light",
}

function dayOf(value: string) {
  return String(value ?? "").slice(0, 10) || "—"
}

function statusVariant(tab: Tab, code: string): BadgeProps["variant"] {
  return (tab === "contract" ? CONTRACT_VARIANT : INVOICE_VARIANT)[code] ?? "outline"
}

export function MobileLedgerCards({
  tab,
  rows,
  onOpen,
  emptyMessage,
}: {
  tab: Tab
  rows: AnyRow[]
  onOpen: (row: AnyRow) => void
  emptyMessage?: ReactNode
}) {
  if (rows.length === 0) {
    return <div className="px-(--frame-panel-header-px) py-4">{emptyMessage}</div>
  }

  return (
    <div className="flex flex-col gap-3 px-(--frame-panel-header-px) py-3">
      {rows.map((row) => {
        const isContract = tab === "contract"
        const c = isContract ? (row as ContractRow) : null
        const i = isContract ? null : (row as InvoiceRow)
        const title = isContract ? c!.vendorName : i!.supplierName
        const day = dayOf(isContract ? c!.makedate : i!.billdate)
        const sub = isContract ? c!.name : i!.billcode
        const extra = isContract
          ? c!.payProtocol || c!.buyMethod || "—"
          : i!.bizName || i!.buyMethod || "—"

        return (
          <Card
            key={row.pk}
            size="sm"
            className="w-full cursor-pointer"
            onClick={() => onOpen(row)}
          >
            <CardHeader>
              <CardTitle
                className="min-w-0 line-clamp-2 whitespace-normal"
                title={title || "—"}
              >
                {title || "—"}
              </CardTitle>
              <CardDescription className="truncate">
                {day} · {sub || "—"}
              </CardDescription>
              <CardAction>
                <Badge variant={statusVariant(tab, row.statusCode)} className="shrink-0">
                  {row.status}
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {/* 与供应商卡/库存卡同款的浅灰数据面板，承托核心金额与日期。 */}
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">价税合计</div>
                  <div className="font-medium tabular-nums text-foreground">
                    {formatYuan(row.amountCents)}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">
                    {isContract ? "签订日" : "开票日"}
                  </div>
                  <div className="font-medium tabular-nums text-foreground">{day}</div>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="min-w-0 truncate" title={extra}>
                  {extra}
                </span>
                <span className="shrink-0">
                  {row.attCount ? `已归档 ${row.attCount}` : "未归档"}
                </span>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
