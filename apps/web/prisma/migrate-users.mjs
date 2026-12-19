// 用户迁移：老采购中心 data.sqlite → 新后端 app.db
//
// 范围（2026-11-29 老板定）：只迁账号和密码；角色按老库映射，避免重建后全员 viewer。
//   - username / name / password_hash 原样搬（scrypt `<salt>:<hash>`，账号密码不变）
//   - role：老库 admin → 新库 admin；editor / viewer / supplier → viewer
//     （新栈目前只区分 admin 与 viewer）
//   - status 留新表默认值 approved；sessions 不迁：迁移后所有人重新登录
//
// 可重复执行：按 username upsert。**已有用户的 role 不被覆盖**——
// 这样手工提权过的账号不会因为重跑脚本被打回 viewer；
// 只有新建账号才按老库角色落值。
//
// 用法：
//   OLD_DB=/path/to/procurement-center/data.sqlite node prisma/migrate-users.mjs
// 不传 OLD_DB 时用项目约定路径。
import { DatabaseSync } from 'node:sqlite'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PrismaClient } from '@prisma/client'

const here = fileURLToPath(new URL('.', import.meta.url))
const defaultOld = resolve(here, '../../../../物资采购中心/procurement-center/data.sqlite')
const oldPath = process.env.OLD_DB || defaultOld

if (!existsSync(oldPath)) {
  console.error(`老库不存在: ${oldPath}（用 OLD_DB 指定）`)
  process.exit(1)
}

const old = new DatabaseSync(oldPath, { readOnly: true })
const rows = old.prepare('SELECT username, name, password_hash, role FROM users ORDER BY id').all()
old.close()

// 老库四档角色 → 新栈两档：只有 admin 保持管理员，其余一律 viewer。
const roleOf = (role) => (role === 'admin' ? 'admin' : 'viewer')

if (rows.length === 0) {
  console.error('老库没有用户，未迁移')
  process.exit(1)
}

const prisma = new PrismaClient()
let inserted = 0
let updated = 0

for (const row of rows) {
  if (!row.username || !row.password_hash) {
    console.warn(`跳过无效用户: ${JSON.stringify(row)}`)
    continue
  }
  const data = {
    passwordHash: row.password_hash,
    name: row.name || '',
  }
  const existing = await prisma.user.findUnique({ where: { username: row.username } })
  if (existing) {
    await prisma.user.update({ where: { username: row.username }, data })
    updated++
  } else {
    await prisma.user.create({
      data: { username: row.username, ...data, role: roleOf(row.role) },
    })
    inserted++
  }
}

await prisma.$disconnect()

console.log(`迁移完成：老库 ${rows.length} 个用户，新增 ${inserted}，更新 ${updated}`)
const final = await prisma.user.findMany({
  select: { username: true, name: true, role: true },
})
console.log(
  '新库用户:',
  final.map((u) => `${u.username}(${u.name},${u.role})`).join(', ')
)
