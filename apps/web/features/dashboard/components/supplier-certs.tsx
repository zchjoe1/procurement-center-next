"use client"

/**
 * 供应商资质到期：首页右栏的窄卡，对应采购中心「资质到期提醒」。
 *
 * 版型沿用 Margin 的右栏语言（Frame + 19rem rail），行高与值都用 tabular-nums，
 * 与上方的 Margin Summary 对齐。数据来自 `/api/cert-alerts`（30 天窗口）。
 */
import { useCallback, useEffect, useState } from "react"
import { ShieldCheck } from "lucide-react"

import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

import type { CertPayload, CertRow } from "../ops-types"
import { UI_ICONS } from "./revenue/icons"

const PREVIEW_ROWS = 4

function daysLabel(daysLeft: number) {
  if (daysLeft < 0) return `已过期 ${-daysLeft} 天`
  if (daysLeft === 0) return "今天到期"
  return `剩 ${daysLeft} 天`
}

function DaysBadge({ daysLeft }: { daysLeft: number }) {
  const variant =
    daysLeft < 0 ? "destructive-light" : daysLeft <= 7 ? "warning-light" : "outline"
  return (
    <Badge variant={variant} className="shrink-0 tabular-nums">
      {daysLabel(daysLeft)}
    </Badge>
  )
}

function CertLine({ row }: { row: CertRow }) {
  return (
    <li className="flex h-12 items-center justify-between gap-1.5">
      <div className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-medium" title={row.supplier}>
          {row.supplier}
        </span>
        <span className="truncate text-xs text-muted-foreground" title={row.name}>
          {[row.type, row.name].filter(Boolean).join(" · ")}
        </span>
      </div>
      <DaysBadge daysLeft={row.daysLeft} />
    </li>
  )
}

/** 顶部三格：已过期 / 7 天内到期 / 30 天内到期（后者为窗口内其余项）。 */
function CertStats({ data }: { data: CertPayload }) {
  const later = Math.max(0, data.count - data.expiredCount - data.urgentCount)
  const cells: { label: string; value: number; tone: string }[] = [
    {
      label: "已过期",
      value: data.expiredCount,
      tone: data.expiredCount > 0 ? "text-destructive" : "text-foreground",
    },
    {
      label: "7 天内到期",
      value: data.urgentCount,
      tone: data.urgentCount > 0 ? "text-warning-foreground" : "text-foreground",
    },
    { label: "30 天内到期", value: later, tone: "text-foreground" },
  ]
  return (
    <div className="mb-2.5 grid shrink-0 grid-cols-3 border bg-muted/40">
      {cells.map((cell, index) => (
        <div
          key={cell.label}
          className={index === 0 ? "flex flex-col gap-0.5 px-2.5 py-2" : "flex flex-col gap-0.5 border-l px-2.5 py-2"}
        >
          <span className="truncate text-xs leading-4 text-muted-foreground">
            {cell.label}
          </span>
          <span className={`tabular-nums text-sm leading-5 font-semibold ${cell.tone}`}>
            {cell.value}
          </span>
        </div>
      ))}
    </div>
  )
}

/** 列表背景：每 48px 一条横线，行少时空白处也保持横线节奏。 */
const CERT_LINES =
  "bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_calc(3rem-1px),var(--border)_calc(3rem-1px),var(--border)_3rem)]"

export function SupplierCerts({
  initial,
}: {
  /** 服务端预取的数据；有值时首屏不再发 /api/cert-alerts（性能审计 P2-4）。 */
  initial?: CertPayload | null
} = {}) {
  const [data, setData] = useState<CertPayload | null>(initial ?? null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(!initial)

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/cert-alerts", { cache: "no-store" })
      const json = (await res.json()) as CertPayload & { error?: string }
      if (!res.ok) throw new Error(json?.error ?? `取数失败 HTTP ${res.status}`)
      setData(json)
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "取数失败")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // 服务端已预取就不在挂载后再打一次；预取失败（null）才回退客户端取数。
    if (initial) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [initial, load])

  const rows = data?.rows.slice(0, PREVIEW_ROWS) ?? []

  return (
    <Frame dense stacked spacing="default" className="@container w-full min-w-0">
      <FrameHeader className="min-w-0 flex-row flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile variant="frame" size="sm" aria-hidden="true">
            <ShieldCheck />
          </IconTile>
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle className="flex items-center gap-2">
              资质到期提醒
              {data && data.count > 0 ? (
                <Badge
                  variant={
                    data.expiredCount > 0
                      ? "destructive-light"
                      : data.urgentCount > 0
                        ? "warning-light"
                        : "outline"
                  }
                  radius="full"
                >
                  {data.count}
                </Badge>
              ) : null}
            </FrameTitle>
            <FrameDescription className="truncate">
              30 天内到期或已过期
            </FrameDescription>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={loading ? "正在刷新资质" : "刷新资质"}
          aria-busy={loading}
          disabled={loading}
          onClick={() => {
            setLoading(true)
            void load()
          }}
        >
          {loading ? <Spinner /> : UI_ICONS.refresh}
        </Button>
      </FrameHeader>

      <FramePanel className="flex min-w-0 flex-col">
        {error ? (
          <div className="flex w-full flex-col gap-1">
            <p className="text-sm text-destructive">{error}</p>
            <p className="text-xs text-muted-foreground">
              连不上采购中心，不等于「没有到期」。
            </p>
          </div>
        ) : data && rows.length === 0 ? (
          <div className="flex w-full items-center justify-center text-sm text-muted-foreground">
            暂无到期预警
          </div>
        ) : data ? (
          <>
            {data.count > 0 ? <CertStats data={data} /> : null}
            <ul className={`flex min-h-0 flex-1 flex-col ${CERT_LINES}`}>
              {rows.map((row) => (
                <CertLine key={row.id} row={row} />
              ))}
            </ul>
          </>
        ) : (
          <div className="flex w-full items-center justify-center gap-2 text-sm text-muted-foreground">
            <Spinner />
            正在读取资质
          </div>
        )}
      </FramePanel>

      <FrameFooter className="flex-row flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="tabular-nums">
          {data
            ? `共 ${data.count} 项${
                data.expiredCount > 0 ? ` · 已过期 ${data.expiredCount}` : ""
              }${data.urgentCount > 0 ? ` · 7 天内 ${data.urgentCount}` : ""}`
            : "等待取数"}
        </span>
        {data && data.count > rows.length ? (
          <span className="tabular-nums">全部 {data.count} 项 →</span>
        ) : null}
      </FrameFooter>
    </Frame>
  )
}
