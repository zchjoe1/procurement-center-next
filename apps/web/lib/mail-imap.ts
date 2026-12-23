import net from "node:net"
import tls from "node:tls"

import { resolveSafeImapTarget } from "@/lib/mail-host-guard"

/**
 * 极简 IMAP 客户端（零依赖，Node tls 之上手写）——从老系统 lib/imap.js 平移。
 *
 * 只需要 4 个动作，且全程只读：
 *   EXAMINE（只读打开，比 SELECT 更硬：服务器不会因 FETCH 改 \Seen）
 *   UID SEARCH（增量：只搜比上次更大的 UID）
 *   UID FETCH BODY.PEEK[…]（PEEK ⇒ 不标已读）
 *   LOGOUT
 * ⚠️ IMAP SEARCH 传中文会 ASCII 编码报错 ⇒ 调用方只传 ASCII（发件人域名 + 日期），
 *    中文关键词一律本地过滤。
 */

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

/** IMAP 日期格式：DD-Mon-YYYY（服务端只认英文月份）。 */
export function fmtImapDate(d: Date | string | number): string {
  const x = d instanceof Date ? d : new Date(d)
  return `${String(x.getDate()).padStart(2, "0")}-${MONTHS[x.getMonth()]}-${x.getFullYear()}`
}

/** 从 SEARCH 响应里取 UID 列表（'* SEARCH 1 2 3' ⇒ [1,2,3]）。 */
export function parseSearchUids(text: string): number[] {
  const m = String(text ?? "").match(/^\* SEARCH([\s\S]*)$/m)
  if (!m) return []
  return m[1]
    .trim()
    .split(/\s+/)
    .filter((x) => /^\d+$/.test(x))
    .map(Number)
}

export interface ImapSegment {
  text?: string
  literal?: Buffer
}

/** 按「字面量 {n}\r\n + n 字节」切分为逻辑段（IMAP 的字面量语法）。 */
export function splitLiterals(buf: Buffer): ImapSegment[] {
  const s = buf.toString("binary")
  const out: ImapSegment[] = []
  let i = 0
  while (i < s.length) {
    const m = /\{(\d+)\}\r?\n/.exec(s.slice(i))
    if (!m) {
      out.push({ text: s.slice(i) })
      break
    }
    const at = i + m.index
    out.push({ text: s.slice(i, at) })
    const start = at + m[0].length
    const len = Number(m[1])
    out.push({ literal: Buffer.from(s.slice(start, start + len), "binary") })
    i = start + len
  }
  return out
}

/** 取所有字面量（正文/头部就是通过字面量传回来的）。 */
export function literalsOf(buf: Buffer): Buffer[] {
  return splitLiterals(buf)
    .filter((seg) => seg.literal)
    .map((seg) => seg.literal as Buffer)
}

export interface ImapFetchPair {
  uid: number
  head: Buffer | null
  body: Buffer | null
}

/**
 * 把一次 UID FETCH 的原始响应解析成 [{uid, head, body}]。
 * 线格式：* 12 FETCH (UID 345 BODY[HEADER…] {349}\r\n<349B> BODY[TEXT] {3808}\r\n<3808B> )
 * ⇒ 看到 UID 就开一条新记录，随后的字面量按顺序落 head / body。
 */
export function fetchPairs(buf: Buffer): ImapFetchPair[] {
  const out: ImapFetchPair[] = []
  let cur: ImapFetchPair | null = null
  for (const seg of splitLiterals(buf)) {
    if (seg.literal) {
      if (!cur) continue
      if (cur.head == null) cur.head = seg.literal
      else if (cur.body == null) cur.body = seg.literal
      continue
    }
    const re = /\*\s+\d+\s+FETCH\s*\([^\n]*?UID\s+(\d+)/g
    let m: RegExpExecArray | null
    while ((m = re.exec(seg.text ?? "")) !== null) {
      cur = { uid: Number(m[1]), head: null, body: null }
      out.push(cur)
    }
  }
  return out.filter((x) => x.uid && (x.head != null || x.body != null))
}

export class MiniImap {
  host: string
  port: number
  timeout: number
  tagN = 0
  sock: tls.TLSSocket | null = null
  buf: Buffer = Buffer.alloc(0)
  waiter: (() => void) | null = null

  constructor(opts: { host: string; port?: number; timeout?: number }) {
    this.host = opts.host
    this.port = opts.port || 993
    this.timeout = opts.timeout || 30_000
  }

  private tag(): string {
    this.tagN += 1
    return `a${this.tagN}`
  }

  async connect(): Promise<void> {
    const resolved = await resolveSafeImapTarget(this.host, this.port)
    return new Promise((resolve, reject) => {
      const sock = tls.connect(
        {
          host: resolved.address,
          port: resolved.port,
          // RFC 6066：SNI 只能传域名，不能传 IP 字面量；直连已校验的 IP 防止 DNS Rebinding。
          ...(net.isIP(resolved.host) ? {} : { servername: resolved.host }),
          rejectUnauthorized: true,
        },
        () => {}
      )
      this.sock = sock
      sock.setTimeout(this.timeout)
      sock.once("error", (e) => reject(e))
      sock.once("timeout", () => reject(new Error("IMAP 连接超时")))
      sock.on("data", (d: Buffer) => this.onData(d))
      this.waitFor(/^\* OK/m).then(() => resolve()).catch(reject)
    })
  }

  private onData(d: Buffer) {
    this.buf = Buffer.concat([this.buf, d])
    if (this.waiter) {
      const w = this.waiter
      this.waiter = null
      w()
    }
  }

  waitFor(re: RegExp, deadline?: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const until = deadline ?? Date.now() + this.timeout
      const tick = () => {
        const s = this.buf.toString("binary")
        if (re.test(s)) return resolve(s)
        if (Date.now() > until) return reject(new Error("IMAP 等待响应超时"))
        this.waiter = () => tick()
      }
      tick()
    })
  }

  /** 发一条命令并等它的 tagged 响应（含字面量）。 */
  async cmd(
    line: string
  ): Promise<{ ok: boolean; tag: string; text: string; status: string; detail: string }> {
    const tag = this.tag()
    this.buf = Buffer.alloc(0)
    await new Promise<void>((res, rej) =>
      this.sock!.write(tag + " " + line + "\r\n", (e) => (e ? rej(e) : res()))
    )
    const s = await this.waitFor(new RegExp(`^${tag} (OK|NO|BAD)`, "m"))
    const ok = new RegExp(`^${tag} OK`, "m").test(s)
    const m = new RegExp(`^${tag} (OK|NO|BAD) ?([\\s\\S]*)$`, "m").exec(s)
    return { ok, tag, text: s, status: m ? m[1] : "BAD", detail: m ? m[2].trim() : "" }
  }

  async login(user: string, pass: string): Promise<true> {
    const r = await this.cmd(`LOGIN ${JSON.stringify(String(user))} ${JSON.stringify(String(pass))}`)
    if (!r.ok) throw new Error("IMAP 登录失败：" + (r.detail || r.status))
    return true
  }

  /** 只读打开信箱（EXAMINE ⇒ 任何 FETCH 都不会改 \Seen）。 */
  async examine(mailbox = "INBOX") {
    const r = await this.cmd("EXAMINE " + JSON.stringify(String(mailbox || "INBOX")))
    if (!r.ok) throw new Error("打开信箱失败：" + (r.detail || r.status))
    return r
  }

  /** 按 UID 增量搜索（criteria 必须是 ASCII）。 */
  async uidSearch(criteria: string): Promise<number[]> {
    const r = await this.cmd("UID SEARCH " + criteria)
    if (!r.ok) throw new Error("搜索失败：" + (r.detail || r.status))
    return parseSearchUids(r.text)
  }

  async logout(): Promise<void> {
    try {
      await this.cmd("LOGOUT")
    } catch {
      // 连接已断时 LOGOUT 会失败；下面还会 end 套接字，这里不阻断清理。
    }
    try {
      this.sock?.end()
    } catch {
      // 套接字已关闭：重复 end 可能抛错，收尾清理忽略即可。
    }
  }
}

export interface ImapFetchOptions {
  sinceDays?: number
  lastUid?: number
  fromDomains?: string[]
  mailbox?: string
  timeout?: number
  fetchTimeout?: number
}

export interface ImapFetchResult {
  uidNext: number
  pairs: ImapFetchPair[]
  count: number
}

/** 一次拉取：只读打开 INBOX，取 lastUid 之后的新邮件（只返回原始片段，解析交给 mail-parse）。 */
export async function fetchNewMessages(
  account: { host: string; port?: number; username: string; secret: string },
  opts: ImapFetchOptions = {}
): Promise<ImapFetchResult> {
  const sinceDays = opts.sinceDays || 400
  const lastUid = opts.lastUid || 0
  const client = new MiniImap({
    host: account.host,
    port: account.port || 993,
    timeout: opts.timeout,
  })
  const out: ImapFetchResult = { uidNext: lastUid, pairs: [], count: 0 }
  await client.connect()
  try {
    await client.login(account.username, account.secret)
    await client.examine(opts.mailbox || "INBOX")
    const since = fmtImapDate(Date.now() - sinceDays * 86_400_000)
    // ⚠️ 多个发件人域必须分开搜再合并：IMAP 同一条 SEARCH 里多个条件是 AND（会得 0 封）
    const base = `UID ${lastUid + 1}:* SINCE ${since}`
    const doms = (opts.fromDomains ?? [])
      .map((d) => String(d).replace(/"/g, ""))
      .filter(Boolean)
    const uidSet = new Set<number>()
    const searches = doms.length
      ? doms.map((d) => `${base} FROM "${d}"`)
      : [base]
    for (const crit of searches) {
      const got = await client.uidSearch(crit)
      for (const u of got) uidSet.add(u)
    }
    const want = Array.from(uidSet)
      .filter((u) => u > lastUid)
      .sort((a, b) => a - b)
    if (want.length) {
      const tag = `b${(client.tagN += 1)}`
      client.buf = Buffer.alloc(0)
      await new Promise<void>((res, rej) =>
        client.sock!.write(
          `${tag} UID FETCH ${want.join(",")} (UID BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)] BODY.PEEK[TEXT])\r\n`,
          (e) => (e ? rej(e) : res())
        )
      )
      const raw = await client.waitFor(
        new RegExp(`^${tag} (OK|NO|BAD)`, "m"),
        Date.now() + (opts.fetchTimeout || 120_000)
      )
      const wire = Buffer.from(raw, "binary")
      out.pairs = fetchPairs(wire)
      out.count = want.length
      out.uidNext = Math.max(...want)
    }
  } finally {
    await client.logout()
  }
  return out
}
