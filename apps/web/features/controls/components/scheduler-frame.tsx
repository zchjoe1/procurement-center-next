"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"

import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { Clock } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SettingRow } from "@/components/ui/setting-row"
import { Switch } from "@/components/ui/switch"

/**
 * 后台调度板块（系统设置页）。各定时任务的实时状态 + 页面可改的
 * 间隔与启用开关；改动经 /api/scheduler 落 job_state，调度器下一轮起生效。
 * 视觉照 Signal settings 的 setting-row 卡片：左标签/说明，右控件贴右，
 * 手机纵向堆叠，不再用横向表格，避免窄屏列被裁。
 */

type SchedulerJob = {
  name: string
  label: string
  description: string
  defaultIntervalMs: number
  intervalMs: number
  enabled: boolean
  lastAt: string
  lastOkAt: string
  status: string
  runs: number
  lastMs: number
  error: string
}

/** 常用间隔档位（分钟档到天档）；intervalMs=0 视为默认档，不单独列。 */
const INTERVAL_OPTIONS = [
  { value: "10m", label: "10 分钟", ms: 10 * 60 * 1000 },
  { value: "30m", label: "30 分钟", ms: 30 * 60 * 1000 },
  { value: "1h", label: "1 小时", ms: 60 * 60 * 1000 },
  { value: "4h", label: "4 小时", ms: 4 * 60 * 60 * 1000 },
  { value: "6h", label: "6 小时", ms: 6 * 60 * 60 * 1000 },
  { value: "12h", label: "12 小时", ms: 12 * 60 * 60 * 1000 },
  { value: "24h", label: "1 天", ms: 24 * 60 * 60 * 1000 },
]

function formatInterval(ms: number) {
  const hit = INTERVAL_OPTIONS.find((item) => item.ms === ms)
  return hit ? hit.label : `${Math.round(ms / 60000)} 分钟`
}

function formatTime(iso: string) {
  if (!iso) return "—"
  const date = Date.parse(iso)
  if (!Number.isFinite(date)) return "—"
  // 固定东八区：服务端写库的时间不跟浏览器本地时区漂。
  return new Date(date).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function StatusBadge({ job }: { job: SchedulerJob }) {
  if (!job.lastAt) {
    return (
      <Badge variant="secondary">
        {job.enabled ? "待首跑" : "已停用"}
      </Badge>
    )
  }
  if (job.status === "ok") return <Badge variant="success-light">正常</Badge>
  if (job.status === "shadow") return <Badge variant="info-light">影子模式</Badge>
  if (job.status === "warn") return <Badge variant="warning-light">有告警</Badge>
  return <Badge variant="secondary">{job.status || "未知"}</Badge>
}

export function SchedulerFrame() {
  const [jobs, setJobs] = useState<SchedulerJob[] | null>(null)
  const [saving, setSaving] = useState<string | null>(null)
  const [runningName, setRunningName] = useState<string | null>(null)
  const [confirmRun, setConfirmRun] = useState<SchedulerJob | null>(null)

  useEffect(() => {
    let alive = true
    fetch("/api/scheduler")
      .then(async (res) => {
        const data = (await res.json()) as { ok?: boolean; jobs?: SchedulerJob[] }
        if (!alive) return
        if (data.ok && data.jobs) setJobs(data.jobs)
        else {
          toast.error("调度状态读取失败")
          setJobs([])
        }
      })
      .catch(() => {
        if (!alive) return
        toast.error("调度状态读取失败")
        setJobs([])
      })
    return () => {
      alive = false
    }
  }, [])

  async function patch(name: string, body: { intervalMs?: number; enabled?: boolean }) {
    setSaving(name)
    try {
      const res = await fetch("/api/scheduler", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, ...body }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string; rescheduled?: boolean }
      if (!data.ok) throw new Error(data.error ?? "保存失败")
      toast.success(
        body.enabled === false
          ? "已停用，本轮结束后不再执行"
          : body.enabled === true
            ? data.rescheduled
              ? "已启用并重新排程"
              : "已启用"
            : "间隔已保存，下一轮生效"
      )
      await reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败")
    } finally {
      setSaving(null)
    }
  }

  /** 立即运行：手动补跑一次，结果由调度器照常写进 job_state，这里只提示并刷新。 */
  async function runNow(job: SchedulerJob) {
    setRunningName(job.name)
    try {
      const res = await fetch("/api/scheduler/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: job.name }),
      })
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string }
      if (!data.ok) throw new Error(data.error ?? "运行失败")
      toast.success(data.message || `${job.label} 已运行`)
      await reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "运行失败")
    } finally {
      setRunningName(null)
    }
  }

  /** 保存成功后重拉实时状态。 */
  const reload = async () => {
    try {
      const res = await fetch("/api/scheduler")
      const data = (await res.json()) as { ok?: boolean; jobs?: SchedulerJob[] }
      if (data.ok && data.jobs) setJobs(data.jobs)
    } catch {
      // 状态刷新失败不打断保存成功流；下次进页面会重读。
    }
  }

  return (
    <Frame spacing="sm" dense className="w-full">
      <FrameHeader className="flex-row items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile size="sm" aria-hidden="true">
            <Clock />
          </IconTile>
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>后台调度</FrameTitle>
            <FrameDescription className="text-sm">
              数据同步任务的间隔与启停；间隔改动下一轮生效，停用在当前一轮跑完后停止。
            </FrameDescription>
          </div>
        </div>
        <Button
          nativeButton={false}
          variant="outline"
          render={<Link href="/admin/users" />}
        >
          待审批用户
        </Button>
      </FrameHeader>

      <FramePanel className="bg-card p-0! shadow-none!">
        {jobs === null ? (
          <div className="text-muted-foreground px-4 py-8 text-center text-sm">
            加载中…
          </div>
        ) : jobs.length === 0 ? (
          <div className="text-muted-foreground px-4 py-8 text-center text-sm">
            调度状态读取失败
          </div>
        ) : (
          <FieldGroup className="gap-0">
            {jobs.map((job, index) => (
              <SettingRow
                key={job.name}
                title={job.label}
                titleAddon={<StatusBadge job={job} />}
                last={index === jobs.length - 1}
                description={
                  <>
                    <span className="block">
                      {job.error ? job.error : job.description}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
                      <span>
                        上次运行 {formatTime(job.lastAt)}
                        {job.lastMs > 0
                          ? ` · ${(job.lastMs / 1000).toFixed(1)}s`
                          : ""}
                      </span>
                      <span>上次成功 {formatTime(job.lastOkAt)}</span>
                      <span>
                        累计 {job.runs > 0 ? `${job.runs} 轮` : "—"}
                      </span>
                    </span>
                  </>
                }
              >
                <div className="flex flex-wrap items-center gap-3">
                  <Select
                    value={
                      INTERVAL_OPTIONS.find((item) => item.ms === job.intervalMs) ?? {
                        value: `custom:${job.intervalMs}`,
                        label: formatInterval(job.intervalMs),
                        ms: job.intervalMs,
                      }
                    }
                    onValueChange={(option) => {
                      if (!option) return
                      if (option.value.startsWith("custom:")) return
                      void patch(job.name, { intervalMs: option.ms })
                    }}
                    items={INTERVAL_OPTIONS}
                    disabled={saving === job.name}
                    modal={false}
                  >
                    <SelectTrigger
                      aria-label={`${job.label}间隔`}
                      className="w-32 gap-2 font-normal text-foreground data-[size=default]:h-8"
                    >
                      <SelectValue>
                        {(item: { label: string } | null) => item?.label ?? formatInterval(job.intervalMs)}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent align="start" alignItemWithTrigger={false} side="bottom" sideOffset={4}>
                      <SelectGroup>
                        {INTERVAL_OPTIONS.map((item) => (
                          <SelectItem
                            key={item.value}
                            value={item}
                            className="rounded-sm py-1.5 pr-8 pl-2.5"
                          >
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <Switch
                    aria-label={`${job.label}启用`}
                    checked={job.enabled}
                    disabled={saving === job.name}
                    onCheckedChange={(checked) => void patch(job.name, { enabled: checked })}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving === job.name || runningName === job.name}
                    onClick={() => setConfirmRun(job)}
                  >
                    {runningName === job.name ? "运行中…" : "立即运行"}
                  </Button>
                </div>
              </SettingRow>
            ))}
          </FieldGroup>
        )}
      </FramePanel>

      <AlertDialog
        open={confirmRun !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmRun(null)
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>立即运行「{confirmRun?.label ?? ""}」？</AlertDialogTitle>
            <AlertDialogDescription>
              会立刻手动跑一轮，不受当前间隔限制；同一任务正在运行时不会重复执行。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const job = confirmRun
                setConfirmRun(null)
                if (job) void runNow(job)
              }}
            >
              立即运行
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Frame>
  )
}
