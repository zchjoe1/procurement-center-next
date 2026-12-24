"use client"

import { forwardRef, useImperativeHandle, useRef } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { extractStandard } from "./std-extract-client"

/**
 * 标准上传（全自动、无面板版）。
 *
 * 点「上传标准」→ 系统文件选择器 → 选完自动识别（图片/扫描件走视觉模型，
 * PDF 文本层走文本模型）→ 识别完直接入库；全程只有 toast 反馈，不弹面板。
 * 仅「标准号冲突」/「版本替换」两种情况用带操作按钮的 toast 请确认（老栈口径：
 * 2026-11-02 老板定「不要手动填写，一切自动化」；2026-12-04 再去掉弹窗壳）。
 */
export type StandardUploaderHandle = {
  open: () => void
}

type Conflict = {
  conflict: true
  level: string
  existing: { id: number; standard_no: string; material_name: string; effective_date: string }
  new_effective_date: string
}

type ReplaceCandidate = {
  replaceCandidate: { oldId: number; oldNo: string; oldName: string }
}

const LEVEL_TEXT: Record<string, string> = {
  newer: "库里已有同号标准，本次执行日期更新",
  same: "库里已有同号标准，执行日期相同",
  older: "库里已有同号标准，本次执行日期更早",
  date_unknown: "库里已有同号标准，无法比较执行日期",
}

const ACCEPT = ".pdf,.docx,.jpg,.jpeg,.png,.gif"
const MAX_SIZE = 20 * 1024 * 1024

export const StandardUploader = forwardRef<StandardUploaderHandle>(function StandardUploader(
  _,
  ref
) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const pickedFileRef = useRef<File | null>(null)
  const rawVisionRef = useRef("")
  const valuesRef = useRef<Record<string, string>>({})
  const runIdRef = useRef(0)
  const busyRef = useRef(false)
  const awaitingConfirmRef = useRef(false)
  const toastIdRef = useRef<string | number | undefined>(undefined)

  useImperativeHandle(ref, () => ({
    open: () => {
      if (busyRef.current) return
      inputRef.current?.click()
    },
  }))

  function resetAll() {
    runIdRef.current++
    pickedFileRef.current = null
    rawVisionRef.current = ""
    valuesRef.current = {}
    busyRef.current = false
    awaitingConfirmRef.current = false
    toastIdRef.current = undefined
  }

  function buildPayload(extra: { force?: boolean; forceReplace?: number } = {}): FormData | null {
    const file = pickedFileRef.current
    if (!file) return null
    const payload = new FormData()
    payload.set("file", file)
    for (const [key, value] of Object.entries(valuesRef.current)) {
      if (value) payload.set(key, value)
    }
    if (rawVisionRef.current) payload.set("raw_vision_output", rawVisionRef.current)
    if (extra.force) payload.set("force", "1")
    if (extra.forceReplace) payload.set("force_replace", String(extra.forceReplace))
    return payload
  }

  function say(message: string, options: Parameters<typeof toast.loading>[1] = {}) {
    const id = toastIdRef.current ?? Math.random().toString(36).slice(2)
    toastIdRef.current = id
    toast.loading(message, { id, duration: Infinity, ...options })
    return id
  }

  async function submit(extra: { force?: boolean; forceReplace?: number } = {}) {
    // 确认弹窗期间由 awaitingConfirmRef 挡住新选文件；确认按钮带 force 参数重入。
    if (extra.force || extra.forceReplace) awaitingConfirmRef.current = false
    const payload = buildPayload(extra)
    if (!payload) {
      say("请先选择标准原件")
      resetAll()
      return
    }
    busyRef.current = true
    try {
      const response = await fetch("/api/standards/upload", { method: "POST", body: payload })
      const data = await response.json()
      if (data.conflict) {
        const conflict = data as Conflict
        awaitingConfirmRef.current = true
        say(`标准号重复：${conflict.existing.standard_no}。${LEVEL_TEXT[conflict.level] ?? LEVEL_TEXT.date_unknown}（现有记录 #${conflict.existing.id}，${conflict.existing.material_name || "未填物料名"}）。确认后将用本次识别字段覆盖，留空字段保留原值。`, {
          action: {
            label: "确认覆盖",
            onClick: () => {
              void submit({ force: true })
            },
          },
          cancel: {
            label: "放弃",
            onClick: () => resetAll(),
          },
        })
        return
      }
      if (data.replaceCandidate) {
        const replace = (data as ReplaceCandidate).replaceCandidate
        awaitingConfirmRef.current = true
        say(`检测到版本替换：${replace.oldNo}（${replace.oldName}）。确认后旧版将标记为已废止，新版按新增入库。`, {
          action: {
            label: "确认替换",
            onClick: () => {
              void submit({ forceReplace: replace.oldId })
            },
          },
          cancel: {
            label: "放弃",
            onClick: () => resetAll(),
          },
        })
        return
      }
      if (!response.ok || !data.ok) {
        toast.error(data.error ?? "上传失败", { id: toastIdRef.current! })
        resetAll()
        return
      }
      const doneMsg = data.updated ? "已覆盖同号标准" : "标准已上传"
      toast.success(
        data.needReview ? `${doneMsg}，但含 ? 不确定数值，请人工复核` : doneMsg,
        {
          id: toastIdRef.current,
          duration: data.needReview ? 8000 : 4000,
        }
      )
      resetAll()
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "上传失败，请重试", { id: toastIdRef.current! })
      resetAll()
    } finally {
      busyRef.current = false
    }
  }

  async function autoExtract(file: File, toastId: string | number) {
    const runId = ++runIdRef.current
    try {
      const result = await extractStandard(file)
      if (runId !== runIdRef.current) return
      if (!String(result.fields.material_name || "").trim()) {
        toast.error(
          "自动识别没能取出物料名称，通常是原件没有标准正文页或扫描过于模糊，请换清晰原件重试。",
          { id: toastId, duration: 6000 }
        )
        resetAll()
        return
      }
      valuesRef.current = {
        ...valuesRef.current,
        ...result.fields,
        subcategory: valuesRef.current.subcategory || result.fields.subcategory || "",
      }
      rawVisionRef.current = result.raw
      toast.loading("识别完成，正在保存…", { id: toastId, duration: Infinity })
      await submit()
    } catch (error) {
      if (runId !== runIdRef.current) return
      const message = error instanceof Error ? error.message : "识别失败"
      toast.error(message, { id: toastId, duration: 6000 })
      resetAll()
    }
  }

  function onPick(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_SIZE) {
      toast.error(`文件超过 20 MB 上限（${file.name}）`)
      return
    }
    if (busyRef.current || awaitingConfirmRef.current) {
      toast.error("上一份标准还在处理中，请稍候")
      return
    }
    pickedFileRef.current = file
    rawVisionRef.current = ""
    valuesRef.current = {}
    busyRef.current = true
    const id = say(`正在识别 ${file.name}，约需 1~2 分钟，完成后自动入库…`)
    void autoExtract(file, id)
  }

  return (
    <input
      ref={inputRef}
      type="file"
      accept={ACCEPT}
      className="sr-only"
      aria-hidden="true"
      tabIndex={-1}
      onChange={(event) => {
        onPick(event.target.files?.[0])
        event.target.value = "" // 允许连续上传同一文件
      }}
    />
  )
})
