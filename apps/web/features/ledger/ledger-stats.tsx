"use client"

import {
  ClipboardListIcon,
  FileTextIcon,
  ReceiptTextIcon,
  WalletIcon,
} from "lucide-react"

import { KpiCard } from "@/features/suppliers/kpi-card"

import type { LedgerMonthly, LedgerSummary } from "@/lib/ledger-data"

/** 金额：不足 1 亿用「万」，超过用「亿」—— 合同合计 67 亿，全按万写是六位数读不动。 */
export function formatAmount(cents: number) {
  const yuan = (cents ?? 0) / 100
  if (Math.abs(yuan) >= 1e8) {
    return { value: (yuan / 1e8).toFixed(2), unit: "亿元" }
  }
  return { value: (yuan / 1e4).toFixed(1), unit: "万元" }
}

/** 图表轴/提示用的短金额：¥8,292 万 / ¥1.23 亿。 */
export function shortAmount(cents: number) {
  const yuan = (cents ?? 0) / 100
  if (Math.abs(yuan) >= 1e8) return `${(yuan / 1e8).toFixed(2)}亿`
  return `${(yuan / 1e4).toFixed(0)}万`
}

/**
 * 近 12 个月序列，右端是当前选中月。
 *
 * ⛔ 不能只取 monthly 的末 12 条：老板切到 2024-03 时，卡片环比
 *    必须跟着走，否则「表是 3 月、环比是 11 月」——就是老版那种静默错位。
 */
function sliceOf(monthly: LedgerMonthly[], scope: string) {
  if (monthly.length === 0) return []
  const at = scope ? monthly.findIndex((row) => row.month === scope) : -1
  const end = at >= 0 ? at + 1 : monthly.length
  return monthly.slice(Math.max(0, end - 12), end)
}

function deltaOf(series: number[]) {
  if (series.length < 2) return null
  const cur = series[series.length - 1]
  const prev = series[series.length - 2]
  if (!prev) return null
  return ((cur - prev) / prev) * 100
}

/** 环比文案：与替换前口径一致（持平 / 无上月 / ±X.X% 较上月）。 */
function deltaText(delta: number | null) {
  if (delta == null || !Number.isFinite(delta)) return "— 无上月"
  if (delta === 0) return "持平 较上月"
  return `${delta > 0 ? "+" : ""}${delta.toFixed(1)}% 较上月`
}

function Unit({ children }: { children: string }) {
  return <span className="ml-0.5 align-baseline text-sm font-medium">{children}</span>
}

/**
 * 台账四卡：换用供应商管理同款 `KpiCard`（Frame dense + IconTile soft + 语义色数字），
 * 手机横滑 w-72、@2xl 四列网格；数值口径仍来自台账 summary，与列表同源。
 */
export function LedgerStats({
  summary,
  scopeLabel,
}: {
  summary: LedgerSummary
  scopeLabel: string
}) {
  const trail = sliceOf(summary.monthly, summary.scope)

  const contractAmount = formatAmount(summary.contracts.amountCents)
  const invoiceAmount = formatAmount(summary.invoices.amountCents)
  const avgInvoice =
    summary.invoices.n > 0
      ? formatAmount(summary.invoices.amountCents / summary.invoices.n)
      : null

  const series = (metric: "amount" | "count", side: "contract" | "invoice") =>
    trail.map((row) =>
      metric === "amount"
        ? side === "contract"
          ? row.contractCents
          : row.invoiceCents
        : side === "contract"
          ? row.contractN
          : row.invoiceN
    )

  return (
    <div className="@container w-full">
      <div
        role="group"
        aria-label="台账概览"
        className="no-scrollbar flex snap-x snap-mandatory scroll-smooth items-stretch gap-4 overflow-x-auto @2xl:grid @2xl:grid-cols-4 @2xl:snap-none @2xl:overflow-visible"
      >
        <KpiCard
          className="w-72 shrink-0 snap-start @2xl:w-full"
          label="合同金额"
          icon={<FileTextIcon />}
          tone="info"
          value={
            <>
              {contractAmount.value}
              <Unit>{contractAmount.unit}</Unit>
            </>
          }
        >
          <span>本期签订金额</span>
          <span>{deltaText(deltaOf(series("amount", "contract")))}</span>
        </KpiCard>

        <KpiCard
          className="w-72 shrink-0 snap-start @2xl:w-full"
          label="合同份数"
          icon={<ClipboardListIcon />}
          tone="muted"
          value={
            <>
              {summary.contracts.n.toLocaleString("zh-CN")}
              <Unit>份</Unit>
            </>
          }
        >
          <span>{scopeLabel}签订</span>
          <span>{deltaText(deltaOf(series("count", "contract")))}</span>
        </KpiCard>

        <KpiCard
          className="w-72 shrink-0 snap-start @2xl:w-full"
          label="发票金额"
          icon={<WalletIcon />}
          tone="success"
          value={
            <>
              {invoiceAmount.value}
              <Unit>{invoiceAmount.unit}</Unit>
            </>
          }
        >
          <span>
            {avgInvoice ? `均票 ${avgInvoice.value} ${avgInvoice.unit}` : "尚无发票"}
          </span>
          <span>{deltaText(deltaOf(series("amount", "invoice")))}</span>
        </KpiCard>

        <KpiCard
          className="w-72 shrink-0 snap-start @2xl:w-full"
          label="发票张数"
          icon={<ReceiptTextIcon />}
          tone="warning"
          value={
            <>
              {summary.invoices.n.toLocaleString("zh-CN")}
              <Unit>张</Unit>
            </>
          }
        >
          <span>{scopeLabel}开票</span>
          <span>{deltaText(deltaOf(series("count", "invoice")))}</span>
        </KpiCard>
      </div>
    </div>
  )
}
