import { prisma } from "@/lib/db"

/**
 * 邮箱凭证两张表的幂等建表。
 *
 * ⛔ 生产镜像是精简镜像、无 prisma CLI，部署不能依赖手工建表（照
 *    scheduler.ensureJobStateTable / channel-config.ensureAppSettingTable 先例）。
 *    所有读写入口先 await ensureMailTables()；本机 db push 过也不会冲突（IF NOT EXISTS）。
 *    SQL 列名/默认值与 prisma/schema.prisma 的 LedgerMailAccount / LedgerMailMessage 对齐。
 */

let ensurePromise: Promise<void> | null = null

export function ensureMailTables(): Promise<void> {
  if (!ensurePromise) {
    ensurePromise = (async () => {
      await prisma.$executeRawUnsafe(
        `CREATE TABLE IF NOT EXISTS ledger_mail_accounts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL DEFAULT 0,
          provider TEXT NOT NULL DEFAULT '',
          host TEXT NOT NULL DEFAULT '',
          port INTEGER NOT NULL DEFAULT 993,
          tls INTEGER NOT NULL DEFAULT 1,
          username TEXT NOT NULL DEFAULT '',
          secret_enc TEXT NOT NULL DEFAULT '',
          folders TEXT NOT NULL DEFAULT 'INBOX',
          enabled INTEGER NOT NULL DEFAULT 1,
          readonly INTEGER NOT NULL DEFAULT 1,
          since_days INTEGER NOT NULL DEFAULT 400,
          last_uid INTEGER NOT NULL DEFAULT 0,
          last_ok_at TEXT NOT NULL DEFAULT '',
          last_error TEXT NOT NULL DEFAULT '',
          bind_at TEXT NOT NULL DEFAULT ''
        )`
      )
      await prisma.$executeRawUnsafe(
        `CREATE UNIQUE INDEX IF NOT EXISTS ledger_mail_accounts_user_id_username_key
           ON ledger_mail_accounts(user_id, username)`
      )
      await prisma.$executeRawUnsafe(
        `CREATE TABLE IF NOT EXISTS ledger_mail_messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          account_id INTEGER NOT NULL DEFAULT 0,
          user_id INTEGER,
          mailbox TEXT NOT NULL DEFAULT 'INBOX',
          uid INTEGER NOT NULL,
          msg_date TEXT NOT NULL DEFAULT '',
          from_addr TEXT NOT NULL DEFAULT '',
          subject TEXT NOT NULL DEFAULT '',
          invoice_no TEXT NOT NULL DEFAULT '',
          invoice_date TEXT NOT NULL DEFAULT '',
          amount_cents INTEGER NOT NULL DEFAULT 0,
          net_cents INTEGER NOT NULL DEFAULT 0,
          tax_cents INTEGER NOT NULL DEFAULT 0,
          seller TEXT NOT NULL DEFAULT '',
          buyer TEXT NOT NULL DEFAULT '',
          has_attach INTEGER NOT NULL DEFAULT 0,
          attach_names TEXT NOT NULL DEFAULT '',
          archive_path TEXT NOT NULL DEFAULT '',
          matched_billcode TEXT NOT NULL DEFAULT '',
          match_kind TEXT NOT NULL DEFAULT '',
          claimed_by INTEGER,
          claimed_at TEXT NOT NULL DEFAULT '',
          fetched_at TEXT NOT NULL DEFAULT ''
        )`
      )
      await prisma.$executeRawUnsafe(
        `CREATE UNIQUE INDEX IF NOT EXISTS ledger_mail_messages_account_id_uid_key
           ON ledger_mail_messages(account_id, uid)`
      )
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS ledger_mail_messages_invoice_no_idx ON ledger_mail_messages(invoice_no)`
      )
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS ledger_mail_messages_matched_billcode_idx ON ledger_mail_messages(matched_billcode)`
      )
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS ledger_mail_messages_user_id_idx ON ledger_mail_messages(user_id)`
      )
    })().catch((error: unknown) => {
      ensurePromise = null
      throw error
    })
  }
  return ensurePromise
}
