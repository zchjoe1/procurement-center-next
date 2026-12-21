/**
 * 外部通道配置（系统设置页「外部通道」板块的后端读取层）。
 *
 * 键值存 app_setting 表（AppSetting 模型）。解析顺序：库内覆盖 →
 * 环境变量 → 代码默认值，保证不配置任何东西时行为与从前一致。
 *
 * 键清单（与 API 白名单、设置页字段一一对应）：
 *   bridge.baseUrl    NC/LIMS 桥地址（现存量/合同发票/质量共用）
 *   llm.baseUrl       大模型网关地址（New API，OpenAI 兼容）
 *   llm.apiKey        大模型网关 Key（机密：接口只回脱敏值）
 *   llm.visionModel   视觉识别模型 id（标准文件图片识别）
 *   llm.textModel     文本解析模型 id（PDF 全文解析）
 */

import { prisma } from "@/lib/db"

import { decryptSecret, encryptSecret, isEncrypted } from "./mail-secrets"

export const CHANNEL_KEYS = [  "bridge.baseUrl",
  "llm.baseUrl",
  "llm.apiKey",
  "llm.visionModel",
  "llm.textModel",
] as const

export type ChannelKey = (typeof CHANNEL_KEYS)[number]

/** 机密键：GET 只回脱敏值；PUT 收到脱敏占位串时拒绝落库。 */
export const SECRET_KEYS: readonly ChannelKey[] = ["llm.apiKey"]

const FALLBACKS: Record<ChannelKey, { env: string; fallback: string }> = {
  "bridge.baseUrl": { env: "NC_BRIDGE_URL", fallback: "" },
  "llm.baseUrl": { env: "LLM_BASE_URL", fallback: "http://127.0.0.1:3002/v1" },
  "llm.apiKey": { env: "LLM_API_KEY", fallback: "" },
  "llm.visionModel": { env: "LLM_VISION_MODEL", fallback: "mimo-v2.6-pro" },
  "llm.textModel": { env: "LLM_TEXT_MODEL", fallback: "deepseek-v4.1-flash" },
}

export type ChannelSource = "db" | "env" | "default"

export interface ChannelValue {
  value: string
  source: ChannelSource
}

// ⛔ 生产镜像是精简镜像、无 prisma CLI，部署不能依赖手工建表——照
//    scheduler 的 ensureJobStateTable 先例，首次读写前幂等建表。
//    尽力而为：建表失败不阻断调用链（表真缺失时后续查询自然报错），
//    失败后清缓存，下次调用重试。进程内只建一次。
let ensurePromise: Promise<void> | null = null

export async function ensureAppSettingTable(): Promise<void> {
  if (!ensurePromise) {
    ensurePromise = prisma
      .$executeRawUnsafe(
        `CREATE TABLE IF NOT EXISTS app_setting (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL DEFAULT '',
          updated_at DATETIME NOT NULL
        )`
      )
      .then(() => undefined)
      .catch((error: unknown) => {
        ensurePromise = null
        console.warn(
          `[channel-config] app_setting 建表失败（下次调用重试）: ${
            error instanceof Error ? error.message : String(error)
          }`
        )
        throw error
      })
  }
  try {
    await ensurePromise
  } catch {
    // 吞掉建表失败：让后续查询自然报错（错误信息更贴近调用现场）。
  }
}

/** 按库 → 环境 → 默认的顺序解析单个键。trim 掉首尾空白。 */
export async function getChannel(key: ChannelKey): Promise<ChannelValue> {
  await ensureAppSettingTable()
  const row = await prisma.appSetting.findUnique({ where: { key } })
  if (row && row.value.trim()) {
    const stored = row.value.trim()
    if (!SECRET_KEYS.includes(key)) return { value: stored, source: "db" }
    if (isEncrypted(stored)) return { value: decryptSecret(stored), source: "db" }
    // 旧版明文机密：读出照常可用，顺手就地加密回写，消除明文落库。
    const encrypted = encryptSecret(stored)
    void prisma.appSetting
      .update({ where: { key }, data: { value: encrypted } })
      .catch(() => undefined)
    return { value: stored, source: "db" }
  }
  const env = process.env[FALLBACKS[key].env]
  if (env && env.trim()) return { value: env.trim(), source: "env" }
  return { value: FALLBACKS[key].fallback, source: "default" }
}

/** 只要值，不要来源。 */
export async function getChannelValue(key: ChannelKey): Promise<string> {
  return (await getChannel(key)).value
}

/** 写库内覆盖值。空串视为「清除该覆盖」，退回环境/默认。 */
export async function setChannelValue(key: ChannelKey, value: string): Promise<void> {
  await ensureAppSettingTable()
  const trimmed = value.trim()
  if (!trimmed) {
    await prisma.appSetting.deleteMany({ where: { key } })
    return
  }
  // 机密键（llm.apiKey）只存 AES-256-GCM 密文（enc:v1:，见 mail-secrets）；
  // 与邮箱授权码共用主密钥（SETTINGS_ENC_KEY / data/.enc_key）。
  const stored = SECRET_KEYS.includes(key) ? encryptSecret(trimmed) : trimmed
  await prisma.appSetting.upsert({ where: { key }, create: { key, value: stored }, update: { value: stored } })
}

/** 保存的值是否是脱敏占位（接口回显的掩码串被原样提交回来时防误存）。 */
export function isMaskedValue(value: string): boolean {
  return value.includes("•")
}

/** 机密键的脱敏显示：只露尾 4 位。 */
export function maskSecret(value: string): string {
  if (!value) return ""
  const tail = value.slice(-4)
  return `${"•".repeat(12)}${tail}`
}

/** 测试结果持久化（`${channelId}.lastTest`），供设置页徽标与描述显示。 */
export interface ChannelTestState {
  ok: boolean
  at: string
  message: string
}

function testStateKey(channelId: string): string {
  return `${channelId}.lastTest`
}

export async function getLastTest(channelId: string): Promise<ChannelTestState | null> {
  await ensureAppSettingTable()
  const row = await prisma.appSetting.findUnique({ where: { key: testStateKey(channelId) } })
  if (!row || !row.value) return null
  try {
    const parsed = JSON.parse(row.value) as Partial<ChannelTestState>
    if (typeof parsed.ok !== "boolean" || typeof parsed.at !== "string") return null
    return { ok: parsed.ok, at: parsed.at, message: typeof parsed.message === "string" ? parsed.message : "" }
  } catch {
    return null
  }
}

export async function setLastTest(channelId: string, state: ChannelTestState): Promise<void> {
  await ensureAppSettingTable()
  await prisma.appSetting.upsert({
    where: { key: testStateKey(channelId) },
    create: { key: testStateKey(channelId), value: JSON.stringify(state) },
    update: { value: JSON.stringify(state) },
  })
}

/** 恢复默认：删掉一组键的库内覆盖（测试状态一并清掉，徽标回到「已配置」）。 */
export async function clearChannelKeys(keys: readonly string[]): Promise<void> {
  await ensureAppSettingTable()
  await prisma.appSetting.deleteMany({ where: { key: { in: [...keys] } } })
}
