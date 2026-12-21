#!/bin/sh
# 容器启动入口：安全闸（schema 差异检查）→ 自动建表（prisma db push）→ 起服务。
#
# ⚠️ 限制：prisma diff 对「新增必填列」会生成重建表（含 DROP TABLE），安全闸会
#    拒绝并报人——这类结构变更要人工对齐（见 docs/schema-align-runbook.md）。
#    可空列/新增表是纯 ADD COLUMN / CREATE TABLE，自动放行。
set -eu

cd /app
PRISMA="node /app/node_modules/prisma/build/index.js"
SCHEMA="apps/web/prisma/schema.prisma"

echo "[migrate] 检查表结构与 schema 差异…"

# ── 加法列预对齐（幂等）────────────────────────────────────────────────
# prisma migrate diff 对 SQLite 的「新增带默认值 NOT NULL 列」会生成重建表
# （CREATE new_users / DROP TABLE users / RENAME），会被下面的安全闸误拦。
# 这里先用与 apps/web/lib/user-columns.ts 同一份清单把已知加法列补上，
# 让后续 diff 为空。只做 ALTER TABLE ADD COLUMN，不删不改任何既有列。
node - <<'NODE' || { echo "[migrate] ✗ 预对齐加法列失败" >&2; exit 1; }
const { existsSync } = require("node:fs")
const { DatabaseSync } = require("node:sqlite")
const url = process.env.DATABASE_URL || ""
const file = url.startsWith("file:") ? url.slice(5).split("?")[0] : url
if (file && file !== ":memory:" && existsSync(file)) {
  const db = new DatabaseSync(file)
  try {
    const hasUsers = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='users'")
      .get()
    if (hasUsers) {
      const cols = new Set(db.prepare("PRAGMA table_info(users)").all().map((c) => c.name))
      const add = [
        ["nc_person", "TEXT NOT NULL DEFAULT ''"],
        ["email", "TEXT NOT NULL DEFAULT ''"],
        ["avatar", "TEXT NOT NULL DEFAULT ''"],
        ["last_login_ip", "TEXT NOT NULL DEFAULT ''"],
      ]
      for (const [name, ddl] of add) {
        if (!cols.has(name)) db.exec(`ALTER TABLE "users" ADD COLUMN "${name}" ${ddl}`)
      }
    }
  } finally {
    db.close()
  }
}
NODE

DIFF_FILE=/tmp/pcn-schema-diff.sql
if ! $PRISMA migrate diff \
      --from-schema-datasource "$SCHEMA" \
      --to-schema-datamodel "$SCHEMA" \
      --script > "$DIFF_FILE" 2>/tmp/pcn-diff-err.txt; then
  echo "[migrate] ✗ 差异检测失败（库打不开或 schema 有误）：" >&2
  cat /tmp/pcn-diff-err.txt >&2
  exit 1
fi

# 安全闸：含破坏性语句就拒绝启动，不自动改生产表。
if grep -Eiq 'DROP TABLE|DROP COLUMN|ALTER COLUMN|RENAME TO' "$DIFF_FILE"; then
  echo "[migrate] ✗ 检测到破坏性结构变更（删表/删列/改列类型/重命名）：" >&2
  grep -Ein 'DROP TABLE|DROP COLUMN|ALTER COLUMN|RENAME TO' "$DIFF_FILE" >&2
  echo "[migrate] 拒绝自动执行，容器不启动。请人工评估并对齐数据库。" >&2
  exit 1
fi

# 无差异（-- This is an empty migration.）或只有 CREATE / ADD COLUMN → 放行。
echo "[migrate] 安全检查通过，执行 prisma db push…"
$PRISMA db push --skip-generate --schema "$SCHEMA"

echo "[migrate] ✓ 表结构已就绪，启动服务"
exec node apps/web/server.js
