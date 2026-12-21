import { prisma } from "@/lib/db"

/**
 * 运行期幂等补列（与 scheduler 的 job_state/inventory_item 同一做法）：
 * 生产镜像没有迁移步骤，老库的 users 表只有 id/username/password_hash/name/
 * role/status/created_at/updated_at/last_login_at；这里首次访问时补齐
 * nc_person / email / avatar / last_login_ip 四列（全部 NOT NULL DEFAULT ''）。
 *
 * 列名全部是字面量常量，不接受外部输入；PRAGMA 只在首次进程生命周期查一次。
 * 失败会重置 promise，下次请求可重试（与 annual-plan-tables 一致）。
 */
let ready: Promise<void> | null = null

const COLUMNS: readonly { name: string; ddl: string }[] = [
  { name: "nc_person", ddl: "TEXT NOT NULL DEFAULT ''" },
  { name: "email", ddl: "TEXT NOT NULL DEFAULT ''" },
  { name: "avatar", ddl: "TEXT NOT NULL DEFAULT ''" },
  { name: "last_login_ip", ddl: "TEXT NOT NULL DEFAULT ''" },
]

async function migrate() {
  const cols = await prisma.$queryRawUnsafe<{ name: string }[]>(
    "PRAGMA table_info(users)"
  )
  const have = new Set(cols.map((col) => col.name))
  for (const column of COLUMNS) {
    if (have.has(column.name)) continue
    if (!/^[a-z_][a-z0-9_]*$/.test(column.name)) {
      throw new Error(`非法列名：${column.name}`)
    }
    await prisma.$executeRawUnsafe(
      `ALTER TABLE users ADD COLUMN "${column.name}" ${column.ddl}`
    )
  }
}

export function ensureUserColumns(): Promise<void> {
  if (!ready) {
    ready = migrate().catch((error) => {
      ready = null
      throw error
    })
  }
  return ready
}
