import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { requireAdmin } from "@/lib/require-admin"
import { prisma } from "@/lib/db"
import { NO_STORE } from "@/lib/http-cache"
import { getScheduler } from "@/lib/scheduler"
import { LIST_LIMITS } from "@/lib/query-limits"

const NO_STORE_HEADERS = { "Cache-Control": NO_STORE } as const

/**
 * 后台调度器设置（系统设置页「后台调度」板块）。
 *
 * GET：各定时任务的静态信息 + job_state 实时状态 + 页面配置（interval_ms 覆盖
 *      值与 enabled）。⛔ 仅管理员可看：调度间隔与失败原因属系统设置，不对普通用户开放。
 * PUT：改单个任务的间隔/启用；停用→启用时把任务重新排程。仅管理员。
 *
 * 间隔语义：interval_ms=0 表示用代码默认值；>0 即时生效（下一轮起算）。
 * 停用：当前一轮跑完后不再排程；启用：立即按启动延迟重新排程。
 */

/** 任务静态信息（name 与 lib/scheduler.ts startScheduler 的注册名一致）。 */
const JOB_META: { name: string; label: string; description: string; defaultIntervalMs: number }[] = [
  {
    name: "inventory-sync",
    label: "库存同步",
    description: "NC 桥拉原材料与产品现存量，约 30 分钟一轮。",
    defaultIntervalMs: 30 * 60 * 1000,
  },
  {
    name: "ledger-sync",
    label: "合同发票同步",
    description: "NC 桥拉合同与发票，替换上月与当月整月。",
    defaultIntervalMs: 60 * 60 * 1000,
  },
  {
    name: "market-sync",
    label: "行情同步",
    description: "东财期货 / 长江有色 / 钢之家钢铁三源行情。",
    defaultIntervalMs: 6 * 60 * 60 * 1000,
  },
  {
    name: "quality-sync",
    label: "质量同步",
    description: "LIMS 桥拉检测数据，落库后作废质量页快照缓存。",
    defaultIntervalMs: 4 * 60 * 60 * 1000,
  },
  {
    name: "invoice-sync",
    label: "发票增量同步",
    description: "NC 发票增量拉取，每天一轮；落库后自动刷新计划页实际采购数据。",
    defaultIntervalMs: 24 * 60 * 60 * 1000,
  },
  {
    name: "db-backup",
    label: "数据库备份",
    description: "每日一份 VACUUM INTO 一致快照，完整性校验，滚动保留 3 天。",
    defaultIntervalMs: 60 * 60 * 1000,
  },
  {
    name: "mail-sync",
    label: "邮箱凭证同步",
    description: "只读 IMAP 拉取各用户绑定的发票邮箱，匹配台账发票；未绑定时空转。",
    defaultIntervalMs: 30 * 60 * 1000,
  },
  {
    name: "swr-keepalive",
    label: "缓存预热",
    description: "质量概览 / 采购分析 / 供应星图缓存预热（TTL 5 分钟，4 分 30 秒一轮）。",
    defaultIntervalMs: 4.5 * 60 * 1000,
  },
  {
    name: "sessions-cleanup",
    label: "过期会话清理",
    description: "每日清理过期的登录会话（sessions）。",
    defaultIntervalMs: 24 * 60 * 60 * 1000,
  },
  {
    name: "data-health",
    label: "数据健康巡检",
    description: "6 项断言：预警日环比 / 当日检测批次 / 隔离占比 / 主表行数 / 库大小。",
    defaultIntervalMs: 24 * 60 * 60 * 1000,
  },
]

export async function GET(request: NextRequest) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const rows = await prisma.jobState.findMany({ take: LIST_LIMITS.jobStates })
  const byName = new Map(rows.map((row) => [row.name, row]))
  return NextResponse.json(
    {
      ok: true,
      jobs: JOB_META.map((meta) => {
        const row = byName.get(meta.name)
        return {
          ...meta,
          intervalMs: row?.intervalMs && row.intervalMs > 0 ? row.intervalMs : meta.defaultIntervalMs,
          enabled: row?.enabled ?? true,
          lastAt: row?.lastAt ?? "",
          lastOkAt: row?.lastOkAt ?? "",
          status: row?.status ?? "",
          runs: row?.runs ?? 0,
          lastMs: row?.lastMs ?? 0,
          error: row?.error ?? "",
        }
      }),
    },
    { headers: NO_STORE_HEADERS }
  )
}

export async function PUT(request: NextRequest) {
  const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!user) {
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401, headers: NO_STORE_HEADERS })
  }
  if (user.role !== "admin") {
    return NextResponse.json({ ok: false, error: "仅管理员可修改调度设置" }, { status: 403, headers: NO_STORE_HEADERS })
  }

  let body: { name?: string; intervalMs?: number; enabled?: boolean }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400, headers: NO_STORE_HEADERS })
  }
  const name = String(body.name ?? "")
  const job = JOB_META.find((item) => item.name === name)
  if (!job) {
    return NextResponse.json({ ok: false, error: "未知任务" }, { status: 400, headers: NO_STORE_HEADERS })
  }
  if (body.intervalMs !== undefined && (!Number.isFinite(body.intervalMs) || body.intervalMs < 0 || body.intervalMs > 30 * 24 * 60 * 60 * 1000)) {
    return NextResponse.json({ ok: false, error: "间隔超出允许范围" }, { status: 400, headers: NO_STORE_HEADERS })
  }

  const patch: { intervalMs?: number; enabled?: boolean } = {}
  if (body.intervalMs !== undefined) patch.intervalMs = Math.round(body.intervalMs)
  if (body.enabled !== undefined) patch.enabled = body.enabled

  // 写配置 + 立即生效：启用一个未在排程的任务时重新挂上计时器。
  // prismaJobStore 的 writeConfig 只写库；重排程走进程内单例，dev 多进程下
  // 仅当前进程生效（与调度器本身的进程模型一致）。
  await prisma.jobState.upsert({
    where: { name },
    create: {
      name,
      lastAt: "",
      status: "",
      error: "",
      ...(patch.intervalMs !== undefined ? { intervalMs: patch.intervalMs } : {}),
      ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
    },
    update: patch,
  })

  const scheduler = getScheduler()
  let rescheduled = false
  if (scheduler && body.enabled === true) {
    rescheduled = scheduler.scheduleJob(name)
  }

  return NextResponse.json({ ok: true, rescheduled }, { headers: NO_STORE_HEADERS })
}
