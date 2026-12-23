import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"
import fs from "node:fs"
import path from "node:path"

/**
 * 邮箱凭据（IMAP 授权码 / 客户端专用密码）的落盘加密。
 *
 * 从老系统 lib/secrets.js 平移，算法与存储格式保持一致：
 * - AES-256-GCM（认证加密，防篡改），存储格式 `enc:v1:<base64(iv|tag|ciphertext)>`
 * - 无前缀视为历史明文，解密原样返回；解密失败返回 ''（降级不崩）
 *
 * 主密钥来源（按优先级）：
 *   1) 环境变量 SETTINGS_ENC_KEY（64 hex 或 base64 的 32 字节）
 *   2) 数据库同目录的 `.enc_key`（首次自动生成，0600）。生产挂载
 *      /app/apps/web/data 即持久化；本机为 apps/web/data/.enc_key。
 * ⚠️ 主密钥丢失 ⇒ 已绑定的授权码解不开，只能解绑重绑（不崩服务）。
 * ⚠️ 明文永不进日志 / 接口回显；对外只给 hasSecret。
 */

const PREFIX = "enc:v1:"

let cachedKey: Buffer | null = null

/** 数据库文件所在目录（与 DATABASE_URL 的 SQLite 路径同目录）。 */
function dataDir(): string {
  const url = process.env.DATABASE_URL ?? ""
  const match = url.match(/^file:(.+)$/)
  if (match) {
    const raw = match[1]
    const abs = raw.startsWith("/")
      ? raw
      : path.resolve(/* turbopackIgnore: true */ process.cwd(), "prisma", raw)
    return path.dirname(abs)
  }
  return path.join(/* turbopackIgnore: true */ process.cwd(), "data")
}

function keyFilePath(): string {
  return path.join(/* turbopackIgnore: true */ dataDir(), ".enc_key")
}

function getMasterKey(): Buffer {
  if (cachedKey) return cachedKey
  const env = String(process.env.SETTINGS_ENC_KEY ?? "").trim()
  if (env) {
    const key = /^[0-9a-fA-F]{64}$/.test(env)
      ? Buffer.from(env, "hex")
      : Buffer.from(env, "base64")
    if (key.length !== 32) {
      throw new Error("SETTINGS_ENC_KEY 须为 32 字节（64 位 hex 或 base64）")
    }
    cachedKey = key
    return key
  }
  const file = keyFilePath()
  try {
    // ⛔ turbopackIgnore：.enc_key 是运行期数据卷里的密钥文件，绝不纳入 build 文件追踪。
    if (fs.existsSync(/* turbopackIgnore: true */ file)) {
      const key = Buffer.from(
        fs.readFileSync(/* turbopackIgnore: true */ file, "utf8").trim(),
        "hex"
      )
      if (key.length === 32) {
        cachedKey = key
        return key
      }
    }
  } catch {
    // 读失败按「还没生成」处理
  }
  const key = randomBytes(32)
  try {
    fs.mkdirSync(/* turbopackIgnore: true */ path.dirname(file), { recursive: true })
    fs.writeFileSync(/* turbopackIgnore: true */ file, key.toString("hex"), { mode: 0o600 })
  } catch (error) {
    console.warn(
      `[mail-secrets] 主密钥文件写入失败（仅本次进程有效）: ${
        error instanceof Error ? error.message : String(error)
      }`
    )
  }
  cachedKey = key
  return key
}

export function isEncrypted(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(PREFIX)
}

/** 加密单值；空值 / 已加密值原样返回（幂等）。 */
export function encryptSecret(plain: string | null | undefined): string {
  if (plain == null || plain === "") return ""
  const text = String(plain)
  if (text.startsWith(PREFIX)) return text
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", getMasterKey(), iv)
  const ct = Buffer.concat([cipher.update(text, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return PREFIX + Buffer.concat([iv, tag, ct]).toString("base64")
}

/** 解密单值；无前缀原样返回；解密失败返回 ''（不抛）。 */
export function decryptSecret(stored: string | null | undefined): string {
  if (stored == null) return ""
  const text = String(stored)
  if (!text.startsWith(PREFIX)) return text
  try {
    const raw = Buffer.from(text.slice(PREFIX.length), "base64")
    const iv = raw.subarray(0, 12)
    const tag = raw.subarray(12, 28)
    const ct = raw.subarray(28)
    const decipher = createDecipheriv("aes-256-gcm", getMasterKey(), iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8")
  } catch {
    return ""
  }
}
