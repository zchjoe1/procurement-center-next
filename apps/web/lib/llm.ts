/**
 * 大模型通道（OpenAI 兼容 /v1/chat/completions）—— 自老栈 lib/llm.js 移植。
 *
 * 默认走飞牛 New API 网关；配置解析顺序：系统设置库内覆盖（系统设置页
 * 「外部通道」板块，app_setting 表）→ 环境变量 → 代码默认：
 *   llm.baseUrl      LLM_BASE_URL       默认 http://127.0.0.1:3002/v1
 *   llm.apiKey       LLM_API_KEY        New API 网关 Key（必填，未配置时接口直接报缺 Key）
 *   llm.visionModel  LLM_VISION_MODEL   视觉模型（标准识别），默认 mimo-v2.6-pro
 *   llm.textModel    LLM_TEXT_MODEL     文本模型（PDF 全文解析），默认 deepseek-v4.1-flash
 *
 * 配置页面可改，禁止放模块顶层常量，一律调用时读。
 *
 * ⚠️ 模型 id 必须与网关 /v1/models 返回完全一致，改前先 curl 核对。
 */

import { getChannelValue } from "@/lib/channel-config"

export interface LlmChannelConfig {
  baseUrl: string
  apiKey: string
  visionModel: string
  textModel: string
}

/** 调用时解析全部四个键（页面改完即刻生效）。 */
export async function llmConfig(): Promise<LlmChannelConfig> {
  const [baseUrl, apiKey, visionModel, textModel] = await Promise.all([
    getChannelValue("llm.baseUrl"),
    getChannelValue("llm.apiKey"),
    getChannelValue("llm.visionModel"),
    getChannelValue("llm.textModel"),
  ])
  return { baseUrl: baseUrl.replace(/\/+$/, ""), apiKey, visionModel, textModel }
}

function chatCompletionsUrl(base: string): string {
  const b = (base || "").replace(/\/+$/, "")
  if (b.endsWith("/chat/completions")) return b
  if (b.endsWith("/v1")) return b + "/chat/completions"
  return b + "/v1/chat/completions"
}

export async function llmKeyMissing(): Promise<boolean> {
  return !(await getChannelValue("llm.apiKey"))
}

type LlmResult = { ok: boolean; answer?: string; message?: string }

async function callChat(
  model: string,
  content: unknown,
  timeoutMs: number,
  system: string
): Promise<LlmResult> {
  const { baseUrl, apiKey } = await llmConfig()
  if (!apiKey) {
    return {
      ok: false,
      message:
        "未配置大模型网关 Key（系统设置 → 外部通道 → 大模型网关，或环境变量 LLM_API_KEY）。标准识别走 New API 网关（需鉴权），请配置后重试。",
    }
  }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const resp = await fetch(chatCompletionsUrl(baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + apiKey,
      },
      signal: ctrl.signal,
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content },
        ],
        temperature: 0.1,
      }),
    })
    if (!resp.ok) {
      const t = await resp.text().catch(() => "")
      return { ok: false, message: `模型返回错误 ${resp.status}: ${t.slice(0, 160)}` }
    }
    const j = (await resp.json()) as {
      choices?: { message?: { content?: string; reasoning_content?: string } }[]
    }
    const ans =
      j.choices && j.choices[0]
        ? j.choices[0].message?.content || j.choices[0].message?.reasoning_content || ""
        : ""
    return { ok: true, answer: ans || "（模型无返回内容）" }
  } catch (e) {
    const err = e as Error
    const msg =
      err.name === "AbortError"
        ? `模型调用超时（超过 ${timeoutMs / 1000}s）`
        : "模型调用失败: " + (err.message || err)
    return { ok: false, message: msg }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 视觉识别（标准文件图片）。图片/PDF 抽取较慢，实测约 15~109s，内置 180s 硬上限。
 */
export function callVisionLLM(dataUrl: string, prompt: string): Promise<LlmResult> {
  return llmConfig().then(({ visionModel }) =>
    callChat(
      visionModel,
      [
        { type: "text", text: prompt },
        { type: "image_url", image_url: { url: dataUrl } },
      ],
      180_000,
      "你是原材料采购标准识别助手，擅长从标准文件图片/扫描件中准确提取结构化字段。只输出要求的结构化内容，不要编造未见信息。"
    )
  )
}

/** 文本解析（PDF 抽取出的全文走文本模型）。 */
export function callTextLLM(prompt: string, userText: string): Promise<LlmResult> {
  return llmConfig().then(({ textModel }) =>
    callChat(
      textModel,
      prompt + "\n\n以下是标准文件全文文本：\n\n" + userText.slice(0, 60_000),
      120_000,
      "你是原材料采购标准识别助手，擅长从标准文件文本中准确提取结构化字段。只输出要求的结构化内容，不要编造未见信息。"
    )
  )
}
