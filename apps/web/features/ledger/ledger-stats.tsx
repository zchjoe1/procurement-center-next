"use client"

import { InventoryMetricsRow } from "@/components/blocks/solution-inventory-2/inventory-metrics-row"
import {
  type InventoryMetricCard,
  type InventoryMetricTone,
} from "@/components/blocks/solution-inventory-2/data"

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
 * ⛔ 不能只取 monthly 的末 12 条：老板切到 2024-03 时，卡片小图和环比
 *    必须跟着走，否则「表是 3 月、图是 11 月」——就是老版那种静默错位。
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

/** 环比徽章：涨跌用模板的 success-light / warning-light，持平用 secondary。 */
function deltaCard(
  delta: number | null
): Pick<InventoryMetricCard, "delta" | "deltaVariant" | "detail"> {
  if (delta == null || !Number.isFinite(delta)) {
    return { delta: "—", deltaVariant: "secondary", detail: "无上月" }
  }
  if (delta === 0) {
    return { delta: "持平", deltaVariant: "secondary", detail: "较上月" }
  }
  const up = delta > 0
  return {
    delta: `${up ? "+" : ""}${delta.toFixed(1)}%`,
    deltaVariant: up ? "success-light" : "warning-light",
    detail: "较上月",
  }
}

/**
 * 台账四卡：直接用 ReUI `solution-inventory-2` 的 `InventoryMetricsRow`
 * （标准知识库同款指标带），数值口径仍来自台账 summary，与列表同源。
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

  const cAmt = series("amount", "contract")
  const cN = series("count", "contract")
  const iAmt = series("amount", "invoice")
  const iN = series("count", "invoice")

  const tones: Record<string, InventoryMetricTone> = {
    "contract-amount": "info",
    "contract-count": "warning",
    "invoice-amount": "success",
    "invoice-count": "danger",
  }

  const cards: InventoryMetricCard[] = [
    {
      id: "contract-amount",
      title: "合同金额",
      label: "本期签订金额",
      value: contractAmount.value,
      ...deltaCard(deltaOf(cAmt)),
      tone: tones["contract-amount"],
      sparkline: cAmt,
      sparkLabel: "合同金额近 12 个月走势",
    },
    {
      id: "contract-count",
      title: "合同份数",
      label: `${scopeLabel}签订`,
      value: summary.contracts.n.toLocaleString("zh-CN"),
      ...deltaCard(deltaOf(cN)),
      tone: tones["contract-count"],
      sparkline: cN,
      sparkLabel: "合同份数近 12 个月走势",
    },
    {
      id: "invoice-amount",
      title: "发票金额",
      label: avgInvoice ? `均票 ${avgInvoice.value} ${avgInvoice.unit}` : "尚无发票",
      value: invoiceAmount.value,
      ...deltaCard(deltaOf(iAmt)),
      tone: tones["invoice-amount"],
      sparkline: iAmt,
      sparkLabel: "发票金额近 12 个月走势",
    },
    {
      id: "invoice-count",
      title: "发票张数",
      label: `${scopeLabel}开票`,
      value: summary.invoices.n.toLocaleString("zh-CN"),
      ...deltaCard(deltaOf(iN)),
      tone: tones["invoice-count"],
      sparkline: iN,
      sparkLabel: "发票张数近 12 个月走势",
    },
  ]

  // InventoryMetricsRow 用 @lg/@3xl 容器查询断点；外层必须有 @container，
  // 否则四卡会落回单列（标准知识库页由 StockLedger 的外层 div 提供）。
  return (
    <div className="@container w-full">
      <InventoryMetricsRow metrics={cards} ariaLabel="台账概览" />
    </div>
  )
}
