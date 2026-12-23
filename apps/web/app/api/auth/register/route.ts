import { Prisma } from "@prisma/client"
import { NextRequest, NextResponse } from "next/server"

import { hashPassword } from "@/lib/auth"
import { clientIp } from "@/lib/client-ip"
import { prisma } from "@/lib/db"
import { ensureUserColumns } from "@/lib/user-columns"

/**
 * 注册入口：
 * - 空库（users 表为 0 行）时，首位注册用户自动引导为已批准的管理员（role=admin, status=approved），
 *   避免冷启动无人可批的死锁；使用进程内串行锁 + 事务 + 最小 id 复核防并发竞态。
 * - 非空库时，注册提交申请（role=viewer, status=pending），不发会话，等管理员批准。
 * - 限流：按 clientIp(request) 做 1 分钟窗口限流（与 forgot-password 同口径），防止注册洪泛与 CPU DoS。
 */
export const dynamic = "force-dynamic"

const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 5
const MAX_KEYS = 500
const attempts = new Map<string, number[]>()

const MAX_USERNAME_LEN = 64
const MAX_NAME_LEN = 64
const MAX_PASSWORD_LEN = 128

/** 单测复位注册限流窗口。 */
export function resetRegisterRateLimit(): void {
  attempts.clear()
}

/** 返回 true 表示本分钟已超过窗口上限。 */
function overLimit(key: string, now = Date.now()): boolean {
  const recent = (attempts.get(key) ?? []).filter((at) => now - at < WINDOW_MS)
  if (recent.length >= MAX_PER_WINDOW) {
    attempts.set(key, recent)
    return true
  }
  recent.push(now)
  attempts.set(key, recent)
  if (attempts.size > MAX_KEYS) {
    const oldest = [...attempts.entries()].sort((a, b) => (a[1][0] ?? 0) - (b[1][0] ?? 0))[0]
    if (oldest) attempts.delete(oldest[0])
  }
  return false
}

/** 串行化本进程内的首次注册检查与写入，避免并发首次注册撞 SQLITE_BUSY 或产生多个首位管理员。 */
let registerQueue: Promise<void> = Promise.resolve()

function withRegisterLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = registerQueue.then(fn, fn)
  registerQueue = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

type Registration =
  | { ok: true; username: string; name: string; password: string }
  | { ok: false; message: string }

export function validateRegistration(body: unknown): Registration {
  const input = (body ?? {}) as Record<string, unknown>
  const username = typeof input.username === "string" ? input.username.trim() : ""
  const name = typeof input.name === "string" ? input.name.trim() : ""
  const password = typeof input.password === "string" ? input.password : ""

  if (username.length < 3) {
    return { ok: false, message: "用户名至少 3 个字符" }
  }
  if (username.length > MAX_USERNAME_LEN) {
    return { ok: false, message: `用户名不能超过 ${MAX_USERNAME_LEN} 个字符` }
  }
  if (!name) {
    return { ok: false, message: "请输入姓名" }
  }
  if (name.length > MAX_NAME_LEN) {
    return { ok: false, message: `姓名不能超过 ${MAX_NAME_LEN} 个字符` }
  }
  if (password.length < 8) {
    return { ok: false, message: "密码至少 8 位" }
  }
  if (password.length > MAX_PASSWORD_LEN) {
    return { ok: false, message: `密码不能超过 ${MAX_PASSWORD_LEN} 位` }
  }
  return { ok: true, username, name, password }
}

/** 轻量状态接口：供前端或部署探测确认当前是否为空库管理员引导模式。 */
export async function GET() {
  try {
    await ensureUserColumns()
    const bootstrap = (await prisma.user.count()) === 0
    return NextResponse.json(
      { ok: true, bootstrap },
      { headers: { "Cache-Control": "no-store" } }
    )
  } catch (error) {
    console.error("查询注册引导状态异常", error)
    return NextResponse.json(
      { ok: false, error: "查询失败，请稍后重试" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    )
  }
}

export async function POST(request: NextRequest) {
  if (overLimit(clientIp(request))) {
    return NextResponse.json(
      {
        ok: false,
        message: "请求过于频繁，请稍后再试",
        error: "请求过于频繁，请稍后再试",
      },
      { status: 429, headers: { "Retry-After": "60" } }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { ok: false, message: "请求格式错误" },
      { status: 400 }
    )
  }

  const parsed = validateRegistration(body)
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, message: parsed.message }, { status: 400 })
  }

  try {
    await ensureUserColumns()
    // 异步 scrypt 放在锁与事务之外，既不阻塞事件循环也不占用 SQLite 写锁。
    const passwordHash = await hashPassword(parsed.password)

    const result = await withRegisterLock(() =>
      prisma.$transaction(async (tx) => {
        const existing = await tx.user.findUnique({
          where: { username: parsed.username },
          select: { id: true },
        })
        if (existing) {
          return { conflict: true as const }
        }

        const existingCount = await tx.user.count()
        let isBootstrap = existingCount === 0
        const created = await tx.user.create({
          data: {
            username: parsed.username,
            name: parsed.name,
            passwordHash,
            role: isBootstrap ? "admin" : "viewer",
            status: isBootstrap ? "approved" : "pending",
          },
          select: {
            id: true,
            username: true,
            name: true,
            role: true,
            status: true,
          },
        })

        // 跨进程竞态兜底：若已获得写锁后发现库内存在更早提交的最小 id，立刻降级回普通待审账号。
        if (isBootstrap) {
          const first = await tx.user.findFirst({
            orderBy: { id: "asc" },
            select: { id: true },
          })
          if (first && first.id !== created.id) {
            await tx.user.update({
              where: { id: created.id },
              data: { role: "viewer", status: "pending" },
            })
            isBootstrap = false
          }
        }

        return { conflict: false as const, user: created, isBootstrap }
      })
    )

    if (result.conflict) {
      return NextResponse.json(
        { ok: false, message: "用户名已存在" },
        { status: 409 }
      )
    }

    if (result.isBootstrap) {
      try {
        await prisma.auditLog.create({
          data: {
            entity: "user",
            entityId: String(result.user.id),
            action: "bootstrap_admin",
            actorId: result.user.id,
            actorName: result.user.name || result.user.username,
            before: "{}",
            after: JSON.stringify({
              username: result.user.username,
              role: "admin",
              status: "approved",
            }),
          },
        })
      } catch (auditError) {
        console.warn(
          `[register] 首位管理员审计写入失败: ${
            auditError instanceof Error ? auditError.message : String(auditError)
          }`
        )
      }

      return NextResponse.json({
        ok: true,
        bootstrap: true,
        message: "首位管理员账号创建成功，请前往登录",
      })
    }

    return NextResponse.json({
      ok: true,
      message: "注册成功，请等待管理员批准",
    })
  } catch (error) {
    // 并发提交撞唯一索引时同样按重名处理。
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { ok: false, message: "用户名已存在" },
        { status: 409 }
      )
    }
    console.error("注册异常", error)
    return NextResponse.json(
      { ok: false, message: "注册失败，请稍后重试" },
      { status: 500 }
    )
  }
}
