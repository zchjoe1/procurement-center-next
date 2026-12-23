import { prisma } from "@/lib/db"
import {
  ImapHostGuardError,
  resolveSafeImapTarget,
} from "@/lib/mail-host-guard"
import { fetchNewMessages, MiniImap } from "@/lib/mail-imap"
import {
  extractInvoiceFields,
  looksLikeInvoice,
  providerOf,
  providerOptions,
  type MailProvider,
} from "@/lib/mail-parse"
import { decryptSecret, encryptSecret } from "@/lib/mail-secrets"
import { ensureMailTables } from "@/lib/mail-tables"

/**
 * 邮箱发票凭证：只读取信 → 抽要素 → 落库 → 与台账发票号匹配。
 * 从老系统 lib/mailsync.js 平移（口径不变）：
 * - 只读：EXAMINE + BODY.PEEK；不改邮箱状态、不删邮件
 * - 凭据只以密文落库（mail-secrets）；接口 / 日志 / 错误里绝不出现明文
 * - 只存必要元数据，不落邮件全文、不落附件正文
 * - 匹配：邮件抽到的发票号 == ledger_invoice.billcode（精确，绝不猜）
 * 新栈契约变化：新用户没有 NC 工号字段（老栈按人过滤凭证），这里所有登录用户
 * 看同一本台账与同一套凭证口径；绑定 / 解绑 / 测试只操作自己的账号。
 */

export interface MailAccountPublic {
  id: number
  provider: string
  providerName: string
  host: string
  port: number
  tls: boolean
  username: string
  hint: string
  auth: MailProvider["auth"]
  bindAt: string
  lastOkAt: string
  lastError: string
  lastUid: number
  /** 已拉取的邮件元数据条数 */
  messages: number
  /** 其中与台账发票号精确匹配上的张数 */
  matched: number
}

export interface MailOverview {
  providers: ReturnType<typeof providerOptions>
  accounts: MailAccountPublic[]
}

export interface MailTestResult {
  ok: boolean
  message: string
}

export interface SaveAccountInput {
  userId: number
  provider?: string
  host?: string
  port?: number | string
  username?: string
  secret?: string
  sinceDays?: number
}

export interface SyncStat {
  accountId: number
  userId: number
  fetched: number
  saved: number
  matched: number
  error: string
}

function nowIso(): string {
  return new Date().toISOString()
}

/** 发件人域白名单（决定服务端搜哪些邮件）；每次取，避免长驻进程读顶层常量。 */
export function mailFromDomains(): string[] {
  return (process.env.MAIL_FROM_DOMAINS || "bgcas,baosteel")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
}

export async function listAccountRows(userId: number) {
  await ensureMailTables()
  return prisma.ledgerMailAccount.findMany({
    where: { userId },
    orderBy: { id: "asc" },
  })
}

async function statsByAccount(userId: number): Promise<Map<number, { n: number; matched: number }>> {
  await ensureMailTables()
  const rows = await prisma.$queryRawUnsafe<
    { account_id: number | bigint; n: number | bigint; matched: number | bigint }[]
  >(
    `SELECT account_id, COUNT(*) AS n,
            SUM(CASE WHEN matched_billcode <> '' THEN 1 ELSE 0 END) AS matched
       FROM ledger_mail_messages WHERE user_id = ? GROUP BY account_id`,
    userId
  )
  const map = new Map<number, { n: number; matched: number }>()
  for (const row of rows) {
    map.set(Number(row.account_id), {
      n: Number(row.n ?? 0),
      matched: Number(row.matched ?? 0),
    })
  }
  return map
}

function toPublic(
  row: {
    id: number
    provider: string
    host: string
    port: number
    tls: number
    username: string
    lastOkAt: string
    lastError: string
    lastUid: number
    bindAt: string
  },
  stat?: { n: number; matched: number }
): MailAccountPublic {
  const p = providerOf(row.provider)
  return {
    id: row.id,
    provider: row.provider,
    providerName: p.name,
    host: row.host,
    port: row.port,
    tls: row.tls !== 0,
    username: row.username,
    hint: p.hint,
    auth: p.auth,
    bindAt: row.bindAt,
    lastOkAt: row.lastOkAt,
    lastError: row.lastError,
    lastUid: row.lastUid,
    messages: stat?.n ?? 0,
    matched: stat?.matched ?? 0,
  }
}

/** 当前用户的邮箱绑定总览（绝不带 secretEnc）。 */
export async function getMailOverview(userId: number): Promise<MailOverview> {
  const rows = await listAccountRows(userId)
  const stats = await statsByAccount(userId)
  return {
    providers: providerOptions(),
    accounts: rows.map((row) => toPublic(row, stats.get(row.id))),
  }
}

/** 绑定 / 更新自己的邮箱（凭据加密；同人同邮箱唯一）。 */
export async function saveAccount(input: SaveAccountInput): Promise<number> {
  await ensureMailTables()
  const provider = String(input.provider || "imap-custom").trim() || "imap-custom"
  const p = providerOf(provider)
  const rawHost = String(input.host || p.host).trim()
  const username = String(input.username || "").trim()
  const secret = String(input.secret || "")
  if (!rawHost) throw new Error("缺少 IMAP 主机")
  if (!username) throw new Error("缺少邮箱账号")
  if (!secret) throw new Error("缺少授权码 / 客户端专用密码")
  if (p.auth !== "app-password") {
    throw new Error(`该邮箱需 OAuth2，暂不支持：${p.name}`)
  }
  const safeTarget = await resolveSafeImapTarget(rawHost, input.port, {
    defaultPort: p.port || 993,
    allowUnresolved: true,
  })
  const host = safeTarget.host
  const port = safeTarget.port
  const sinceDays = Number(input.sinceDays) > 0 ? Math.min(1095, Number(input.sinceDays)) : 400
  const secretEnc = encryptSecret(secret)

  const existing = await prisma.ledgerMailAccount.findUnique({
    where: { userId_username: { userId: input.userId, username } },
  })
  if (existing) {
    await prisma.ledgerMailAccount.update({
      where: { id: existing.id },
      data: { provider, host, port, tls: 1, secretEnc, sinceDays, enabled: 1, lastError: "" },
    })
    return existing.id
  }
  // 界面口径：每人一个发票邮箱（设置页只有一行「邮箱（发票凭证）」）。
  // 换绑另一个邮箱地址 = 替换：旧绑定与它拉下来的邮件元数据一并清掉（换邮箱 = 旧数据不再可信）。
  const previous = await prisma.ledgerMailAccount.findMany({
    where: { userId: input.userId },
    select: { id: true },
  })
  const created = await prisma.$transaction(async (tx) => {
    if (previous.length) {
      await tx.ledgerMailMessage.deleteMany({
        where: { accountId: { in: previous.map((p) => p.id) } },
      })
      await tx.ledgerMailAccount.deleteMany({ where: { userId: input.userId } })
    }
    return tx.ledgerMailAccount.create({
      data: {
        userId: input.userId,
        provider,
        host,
        port,
        tls: 1,
        username,
        secretEnc,
        sinceDays,
        bindAt: nowIso(),
      },
    })
  })
  return created.id
}

/** 解绑：删自己的绑定 + 它拉下来的全部邮件元数据（同一事务）。 */
export async function removeAccount(
  userId: number,
  id: number,
  opts: { isAdmin?: boolean } = {}
): Promise<{ ok: true; removed: number } | { ok: false; status: 403 | 404; message: string }> {
  await ensureMailTables()
  const row = await prisma.ledgerMailAccount.findUnique({ where: { id } })
  if (!row) return { ok: false, status: 404, message: "绑定不存在" }
  if (row.userId !== userId && !opts.isAdmin) {
    return { ok: false, status: 403, message: "只能解绑自己的邮箱" }
  }
  const [, deleted] = await prisma.$transaction([
    prisma.ledgerMailMessage.deleteMany({ where: { accountId: row.id } }),
    prisma.ledgerMailAccount.deleteMany({ where: { id: row.id } }),
  ])
  return { ok: true, removed: deleted.count }
}

/** 绑定前的「测试连接」：真连一次（只读 EXAMINE + LOGOUT），返回可读结论，不回显凭据。 */
export async function testAccount(creds: {
  host?: string
  port?: number | string
  username?: string
  secret?: string
  timeout?: number
}): Promise<MailTestResult> {
  const rawHost = String(creds.host || "").trim()
  const username = String(creds.username || "").trim()
  const secret = String(creds.secret || "")
  if (!rawHost) return { ok: false, message: "缺少 IMAP 主机" }
  if (!username) return { ok: false, message: "缺少邮箱账号" }
  if (!secret) return { ok: false, message: "缺少授权码 / 客户端专用密码" }
  let safeTarget: { host: string; port: number }
  try {
    safeTarget = await resolveSafeImapTarget(rawHost, creds.port, { defaultPort: 993 })
  } catch (error) {
    if (error instanceof ImapHostGuardError) {
      throw error
    }
    const message = String(error instanceof Error ? error.message : error).slice(0, 160)
    const hint = /ENOTFOUND|EAI_AGAIN/i.test(message) ? "（主机名解析失败）" : ""
    return { ok: false, message: message + hint }
  }
  const client = new MiniImap({
    host: safeTarget.host,
    port: safeTarget.port,
    timeout: creds.timeout || 15_000,
  })
  try {
    await client.connect()
    await client.login(username, secret)
    await client.examine("INBOX")
    return { ok: true, message: "连接成功（已只读打开 INBOX）" }
  } catch (error) {
    if (error instanceof ImapHostGuardError) throw error
    const message = String(error instanceof Error ? error.message : error).slice(0, 160)
    const hint = /登录失败|LOGIN/i.test(message)
      ? "（检查账号或授权码；QQ / 163 需先在网页端开启 IMAP 并生成授权码）"
      : /ENOTFOUND|EAI_AGAIN/i.test(message)
        ? "（主机名解析失败）"
        : /ECONNREFUSED|ETIMEDOUT|超时/i.test(message)
          ? "（网络不通或端口被挡）"
          : ""
    return { ok: false, message: message + hint }
  } finally {
    try {
      await client.logout()
    } catch {
      // 连接已断/本就登录失败：logout 是收尾清理，失败不影响本次测试结论。
    }
  }
}

/** 用已绑定的凭据测试连接（不落库，不改状态）。 */
export async function testStoredAccount(
  userId: number,
  id: number,
  opts: { isAdmin?: boolean } = {}
): Promise<MailTestResult | null> {
  await ensureMailTables()
  const row = await prisma.ledgerMailAccount.findUnique({ where: { id } })
  if (!row) return null
  if (row.userId !== userId && !opts.isAdmin) return null
  return testAccount({
    host: row.host,
    port: row.port || 993,
    username: row.username,
    secret: decryptSecret(row.secretEnc),
  })
}

interface ParsedMail {
  subject: string
  from: string
  msgDate: string
  invoiceNo: string
  date: string
  amount: number
  netAmount: number
  taxAmount: number
  seller: string
  buyer: string
}

/** 把头 / 体字面量成对解析成一条记录（HEADER 字面量 + TEXT 字面量）。 */
export function parsePair(headBuf: Buffer | null, bodyBuf: Buffer | null): ParsedMail {
  const head = String(headBuf ?? "").replace(/\r?\n[ \t]+/g, " ")
  const g = (re: RegExp) => {
    const m = head.match(re)
    return m ? m[1].trim() : ""
  }
  const subjectRaw = g(/^SUBJECT:\s*([\s\S]*?)\r?$/im)
  const fromRaw = g(/^FROM:\s*([\s\S]*?)\r?$/im)
  const msgDate = g(/^DATE:\s*([\s\S]*?)\r?$/im)
  const f = extractInvoiceFields({ subject: subjectRaw, text: String(bodyBuf ?? "") })
  return {
    subject: f.subject,
    from: fromRaw,
    msgDate,
    invoiceNo: f.invoiceNo,
    date: f.date,
    amount: f.amount,
    netAmount: f.netAmount,
    taxAmount: f.taxAmount,
    seller: f.seller,
    buyer: f.buyer,
  }
}

function toCents(v: number): number {
  return Math.round((Number(v) || 0) * 100)
}

/** 同步一个账号（只读 IMAP）。返回统计，绝不返回凭据。 */
export async function syncAccount(
  row: {
    id: number
    userId: number
    host: string
    port: number
    username: string
    secretEnc: string
    sinceDays: number
    lastUid: number
  },
  opts: { fromDomains?: string[]; timeout?: number; fetchTimeout?: number } = {}
): Promise<SyncStat> {
  await ensureMailTables()
  const stat: SyncStat = {
    accountId: row.id,
    userId: row.userId,
    fetched: 0,
    saved: 0,
    matched: 0,
    error: "",
  }
  try {
    const secret = decryptSecret(row.secretEnc)
    if (!secret) throw new Error("凭据解密失败（可能主密钥已更换），请重新绑定")
    const result = await fetchNewMessages(
      { host: row.host, port: row.port || 993, username: row.username, secret },
      {
        sinceDays: row.sinceDays || 400,
        lastUid: row.lastUid || 0,
        fromDomains: opts.fromDomains ?? mailFromDomains(),
        timeout: opts.timeout,
        fetchTimeout: opts.fetchTimeout,
      }
    )
    stat.fetched = result.count

    // 先把这批邮件的发票号一次性对上台账（精确匹配）
    const parsed = result.pairs
      .map((p) => ({ uid: p.uid, rec: parsePair(p.head, p.body) }))
      .filter(({ rec }) => rec.invoiceNo || looksLikeInvoice(rec.subject, rec.from))
    const codes = [...new Set(parsed.map(({ rec }) => rec.invoiceNo).filter(Boolean))]
    const invoiceSet = new Set<string>()
    if (codes.length) {
      const hits = await prisma.ledgerInvoice.findMany({
        where: { billcode: { in: codes } },
        select: { billcode: true },
      })
      for (const hit of hits) invoiceSet.add(hit.billcode)
    }

    for (const { uid, rec } of parsed) {
      const billcode = rec.invoiceNo && invoiceSet.has(rec.invoiceNo) ? rec.invoiceNo : ""
      await prisma.ledgerMailMessage.upsert({
        where: { accountId_uid: { accountId: row.id, uid } },
        create: {
          accountId: row.id,
          userId: row.userId,
          uid,
          msgDate: rec.msgDate || "",
          fromAddr: rec.from || "",
          subject: rec.subject || "",
          invoiceNo: rec.invoiceNo || "",
          invoiceDate: rec.date || "",
          amountCents: toCents(rec.amount),
          netCents: toCents(rec.netAmount),
          taxCents: toCents(rec.taxAmount),
          seller: rec.seller || "",
          buyer: rec.buyer || "",
          matchedBillcode: billcode,
          matchKind: billcode ? "invoice_no" : "",
          fetchedAt: nowIso(),
        },
        update: {
          invoiceNo: rec.invoiceNo || "",
          invoiceDate: rec.date || "",
          amountCents: toCents(rec.amount),
          netCents: toCents(rec.netAmount),
          taxCents: toCents(rec.taxAmount),
          seller: rec.seller || "",
          buyer: rec.buyer || "",
          matchedBillcode: billcode,
          matchKind: billcode ? "invoice_no" : "",
          fetchedAt: nowIso(),
        },
      })
      stat.saved += 1
      if (billcode) stat.matched += 1
    }
    await prisma.ledgerMailAccount.update({
      where: { id: row.id },
      data: { lastUid: result.uidNext, lastOkAt: nowIso(), lastError: "" },
    })
  } catch (error) {
    // 错误信息里可能带服务器原文，但绝不含凭据（LOGIN 命令本身不进日志）
    stat.error = String(error instanceof Error ? error.message : error).slice(0, 200)
    await prisma.ledgerMailAccount
      .update({ where: { id: row.id }, data: { lastError: stat.error } })
      .catch(() => {})
  }
  return stat
}

/** 同步全部（或某用户 / 某账号）的启用账号：每个账号独立，一个失败不影响其他。 */
export async function syncAccounts(
  opts: { userId?: number; accountId?: number } & Parameters<typeof syncAccount>[1] = {}
): Promise<SyncStat[]> {
  await ensureMailTables()
  const where: { enabled: number; userId?: number; id?: number } = { enabled: 1 }
  if (opts.userId != null) where.userId = opts.userId
  if (opts.accountId != null) where.id = opts.accountId
  const rows = await prisma.ledgerMailAccount.findMany({ where, orderBy: { id: "asc" } })
  const out: SyncStat[] = []
  for (const row of rows) out.push(await syncAccount(row, opts))
  return out
}

/** 按 id 同步一个账号（绑定成功后的后台首次同步用）。 */
export async function syncAccountById(id: number): Promise<SyncStat | null> {
  await ensureMailTables()
  const row = await prisma.ledgerMailAccount.findUnique({ where: { id } })
  if (!row) return null
  return syncAccount(row)
}

/** 调度任务入口：返回 ok + 摘要（无账号 = 空转成功）。 */
export async function runMailSync(): Promise<{ ok: boolean; message: string }> {
  const results = await syncAccounts()
  if (results.length === 0) return { ok: true, message: "未绑定邮箱，跳过" }
  const failed = results.filter((r) => r.error)
  const fetched = results.reduce((sum, r) => sum + r.fetched, 0)
  const matched = results.reduce((sum, r) => sum + r.matched, 0)
  if (failed.length) {
    return {
      ok: false,
      message: `${failed.length}/${results.length} 个邮箱同步失败：${failed[0].error}`,
    }
  }
  return { ok: true, message: `同步 ${results.length} 个邮箱，新邮件 ${fetched} 封，匹配 ${matched} 封` }
}
