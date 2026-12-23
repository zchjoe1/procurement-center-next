import { NextResponse } from "next/server"

import { PRIVATE_SHORT_CACHE } from "@/lib/http-cache"
import { requireSession } from "@/lib/require-session"

import { prisma } from "@/lib/db"
import type { TrendMonth, TrendPayload } from "@/features/dashboard/trend-types"

/**
 * 采购趋势取数口：本地 purchase_invoice 按 ym 聚合，转成「今年 / 去年」双序列。
 *
 * 迁移说明（2026-11-30）：原先代理老系统 /api/procurement-report，
 * 现在直读本地发票表（invoice-sync 每天同步）。数据同源、契约不变，
 * 前端 procurement-trend.tsx 不需要改。
 *
 * 口径与老系统 trendInvoice 一致：
 * - 金额 = 价税合计 / 100 / 10000 转万元，四舍五入；
 * - 基础过滤排除 NC 草稿态（src=nc 且 nc_status 不在 2,3）；
 * - 同比只比到本年最后一个有数据的月份，避免「半年比全年」。
 */

const TTL_MS = 10 * 60 * 1000

let store: { at: number; rows: { ym: string; amount: number }[] } | null = null

const toWan = (cents: bigint | number | null) =>
  Math.round(Number(cents ?? 0) / 100 / 10000)

async function fetchRows(): Promise<{ ym: string; amount: number }[]> {
  const rows = await prisma.$queryRawUnsafe<
    { ym: string; cents: bigint | number | null }[]
  >(`
    SELECT ym, SUM(total_amount_cents) AS cents
    FROM purchase_invoice
    WHERE ym <> ''
      AND (COALESCE(src,'') <> 'nc' OR COALESCE(nc_status,'') IN ('2','3'))
    GROUP BY ym
  `)
  return rows.map((r) => ({ ym: r.ym, amount: toWan(r.cents) }))
}

function buildPayload(
  rows: { ym: string; amount: number }[],
  requestedYear?: number
): TrendPayload {
  const amounts = new Map<string, number>()
  for (const row of rows) {
    const amount = Number(row.amount)
    if (Number.isFinite(amount)) amounts.set(row.ym, amount)
  }

  const available = [...new Set(rows.map((r) => Number(r.ym.slice(0, 4))))]
    .filter((y) => Number.isFinite(y))
    .sort((a, b) => b - a)

  const year =
    requestedYear && available.includes(requestedYear)
      ? requestedYear
      : (available[0] ?? new Date().getFullYear())

  const months: TrendMonth[] = []
  // 本年实际发生的最后一个月：同比只比到这一月，避免「半年比全年」。
  let lastFilled = 0

  for (let m = 1; m <= 12; m += 1) {
    const mm = String(m).padStart(2, "0")
    const cur = amounts.get(`${year}-${mm}`) ?? null
    const prev = amounts.get(`${year - 1}-${mm}`) ?? null
    if (cur !== null) lastFilled = m
    months.push({
      m,
      label: `${m}月`,
      cur,
      prev,
      yoy:
        cur !== null && prev !== null && prev !== 0
          ? +(((cur - prev) / prev) * 100).toFixed(1)
          : null,
    })
  }

  const filled = months.filter((x) => x.cur !== null)
  const curTotal = filled.reduce((sum, x) => sum + (x.cur ?? 0), 0)
  const prevTotal = months
    .filter((x) => x.m <= lastFilled)
    .reduce((sum, x) => sum + (x.prev ?? 0), 0)
  const peak = filled.reduce<TrendMonth | null>(
    (best, x) => (!best || (x.cur ?? 0) > (best.cur ?? 0) ? x : best),
    null
  )

  return {
    year,
    years: available.slice(0, 6),
    months,
    kpi: {
      curTotal,
      prevTotal,
      yoyPct:
        prevTotal > 0
          ? +(((curTotal - prevTotal) / prevTotal) * 100).toFixed(1)
          : null,
      peakMonth: peak?.label ?? null,
      peakValue: peak?.cur ?? null,
      monthCount: filled.length,
      avg: filled.length ? Math.round(curTotal / filled.length) : 0,
    },
    fetchedAt: new Date().toISOString(),
  }
}

export async function GET(request: Request) {
  const denied = await requireSession(request)
  if (denied) return denied
  const url = new URL(request.url)
  const yearParam = Number(url.searchParams.get("year"))
  const requestedYear =
    Number.isFinite(yearParam) && yearParam > 1900 ? yearParam : undefined

  try {
    let rows: { ym: string; amount: number }[]
    if (store && Date.now() - store.at <= TTL_MS) {
      rows = store.rows
    } else {
      rows = await fetchRows()
      store = rows.length > 0 ? { at: Date.now(), rows } : null
    }
    return NextResponse.json(buildPayload(rows, requestedYear), {
      headers: { "Cache-Control": PRIVATE_SHORT_CACHE },
    })
  } catch (error) {
    console.error("采购趋势取数失败", error)
    const message = "取数失败，请稍后重试"
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
