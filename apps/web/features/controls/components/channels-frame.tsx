"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { FieldGroup } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SettingRow } from "@/components/ui/setting-row"
import {
  EllipsisVerticalIcon,
  PencilIcon,
  Plug,
  RefreshCwIcon,
  Undo2Icon,
} from "lucide-react"

/**
 * 外部通道板块（系统设置页）。数据桥与大模型网关的地址/Key/模型 id 配置，
 * 视觉照 Signal settings：每个分组一个 Frame + setting-row 行卡
 * （左标签说明、右状态与操作），手机纵向堆叠。
 *
 * 后端：/api/settings/channels（GET 登录可读、PUT/DELETE 仅管理员）与
 * /api/settings/channels/test（POST 仅管理员，探活并记录最近结果）。
 * 机密字段只回脱敏值；保存时空串=清除覆盖、退回环境变量/默认值。
 */

interface ChannelField {
  key: string
  label: string
  secret: boolean
  placeholder: string
  source: "db" | "env" | "default"
  value: string
  masked: boolean
}

interface ChannelTestState {
  ok: boolean
  at: string
  message: string
}

interface ChannelRow {
  id: string
  name: string
  description: string
  fields: ChannelField[]
  configured: boolean
  lastTest: ChannelTestState | null
}

interface ChannelSection {
  title: string
  description: string
  rows: string[]
}

/** 板块分组：桥一行；网关两行（服务 + 模型）。 */
const SECTIONS: ChannelSection[] = [
  {
    title: "数据桥",
    description: "NC/LIMS 桥的地址；页面改动保存后立即生效，机密只回显脱敏值。",
    rows: ["bridge"],
  },
  {
    title: "大模型网关",
    description: "OpenAI 兼容网关与识别模型；页面改动保存后立即生效，机密只回显脱敏值。",
    rows: ["llm-gateway", "llm-models"],
  },
]

/** 每行「恢复默认」要清的键（探活记录一并清，徽标回到已配置）。 */
const ROW_CLEAR_KEYS: Record<string, string[]> = {
  bridge: ["bridge.baseUrl", "bridge.lastTest"],
  "llm-gateway": ["llm.baseUrl", "llm.apiKey", "llm.lastTest"],
  "llm-models": ["llm.visionModel", "llm.lastTest"],
}

const SOURCE_TEXT: Record<ChannelField["source"], string> = {
  db: "页面覆盖",
  env: "环境变量",
  default: "默认值",
}

/** 「留空」选项的哨兵值：Base UI Select 用空字符串当未选，不能直接用 ""。 */
const EMPTY_MODEL_VALUE = "__empty__"

type ModelsState = {
  status: "idle" | "loading" | "ready" | "error"
  ids: string[]
  error: string
}

/** 下拉选项：网关返回的模型 id + 已保存/当前值（即使不在列表里也可见可选）+ 留空。 */
function modelOptionsFor(ids: string[], saved: string, current: string) {
  const options: { value: string; label: string }[] = []
  const seen = new Set<string>()
  for (const id of ids) {
    if (!id || seen.has(id)) continue
    seen.add(id)
    options.push({ value: id, label: id })
  }
  for (const candidate of [saved, current]) {
    if (!candidate || seen.has(candidate)) continue
    seen.add(candidate)
    options.push({ value: candidate, label: `${candidate}（当前值）` })
  }
  options.push({
    value: EMPTY_MODEL_VALUE,
    label: "留空（使用环境变量/默认值）",
  })
  return options
}

function StatusBadge({ row }: { row: ChannelRow }) {
  if (!row.configured) {
    return (
      <Badge variant="warning-light">
        <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
        待配置
      </Badge>
    )
  }
  if (row.lastTest) {
    return row.lastTest.ok ? (
      <Badge variant="success-light">
        <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
        已连接
      </Badge>
    ) : (
      <Badge variant="destructive-light">
        <span className="size-1.5 rounded-full bg-destructive" aria-hidden="true" />
        测试失败
      </Badge>
    )
  }
  return (
    <Badge variant="secondary">
      <span className="size-1.5 rounded-full bg-muted-foreground/60" aria-hidden="true" />
      已配置
    </Badge>
  )
}

function formatTestAt(iso: string) {
  const date = Date.parse(iso)
  if (!Number.isFinite(date)) return ""
  // 固定东八区：探活时间由服务端写库，不能跟着浏览器的本地时区漂。
  return new Date(date).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

interface EditState {
  row: ChannelRow
  values: Record<string, string>
}

export function ChannelsFrame() {
  const [rows, setRows] = useState<ChannelRow[] | null>(null)
  const [edit, setEdit] = useState<EditState | null>(null)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState<string | null>(null)
  const [models, setModels] = useState<ModelsState>({
    status: "idle",
    ids: [],
    error: "",
  })
  const [modelsReload, setModelsReload] = useState(0)
  const [manualModelKeys, setManualModelKeys] = useState<Record<string, boolean>>({})
  const editingModelRow = edit?.row.id === "llm-models"

  const reload = useCallback(async () => {
    const res = await fetch("/api/settings/channels")
    const data = (await res.json()) as { ok?: boolean; rows?: ChannelRow[] }
    if (data.ok && data.rows) setRows(data.rows)
    else {
      setRows([])
      toast.error("通道配置读取失败")
    }
  }, [])

  useEffect(() => {
    let alive = true
    fetch("/api/settings/channels")
      .then(async (res) => {
        const data = (await res.json()) as { ok?: boolean; rows?: ChannelRow[] }
        if (!alive) return
        if (data.ok && data.rows) setRows(data.rows)
        else {
          toast.error("通道配置读取失败")
          setRows([])
        }
      })
      .catch(() => {
        if (!alive) return
        toast.error("通道配置读取失败")
        setRows([])
      })
    return () => {
      alive = false
    }
  }, [])

  function openEdit(row: ChannelRow) {
    const values: Record<string, string> = {}
    for (const field of row.fields) {
      // 机密字段留空：空=保持现状（掩码值不能提交回去）。
      values[field.key] = field.secret ? "" : field.value
    }
    setManualModelKeys({})
    setModels(
      row.id === "llm-models"
        ? { status: "loading", ids: [], error: "" }
        : { status: "idle", ids: [], error: "" }
    )
    setEdit({ row, values })
  }

  // 打开「识别模型」编辑弹窗时从网关拉模型列表；失败/为空时表单回退手动输入。
  useEffect(() => {
    if (!editingModelRow) return
    let alive = true
    const controller = new AbortController()
    fetch("/api/settings/channels/models", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as
          | { ok?: boolean; models?: unknown; error?: string }
          | null
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || `模型列表读取失败（HTTP ${res.status}）`)
        }
        const ids = Array.isArray(data.models)
          ? [...new Set(data.models.map((value) => String(value ?? "").trim()).filter(Boolean))]
          : []
        if (alive) setModels({ status: "ready", ids, error: "" })
      })
      .catch((error: unknown) => {
        if (!alive || (error as Error)?.name === "AbortError") return
        setModels({
          status: "error",
          ids: [],
          error: error instanceof Error ? error.message : "模型列表读取失败",
        })
      })
    return () => {
      alive = false
      controller.abort()
    }
  }, [editingModelRow, modelsReload])

  async function saveEdit() {
    if (!edit) return
    setSaving(true)
    try {
      const updates = edit.row.fields
        .filter((field) => !field.secret || edit.values[field.key].trim() !== "")
        .map((field) => ({ key: field.key, value: edit.values[field.key] }))
      const res = await fetch("/api/settings/channels", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updates }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!data.ok) throw new Error(data.error ?? "保存失败")
      toast.success("通道配置已保存，立即生效")
      setEdit(null)
      await reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败")
    } finally {
      setSaving(false)
    }
  }

  async function testRow(row: ChannelRow) {
    setTesting(row.id)
    try {
      const res = await fetch("/api/settings/channels/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: row.id.startsWith("llm") ? "llm" : row.id }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        error?: string
        test?: { ok: boolean; message: string }
      }
      if (!data.ok) throw new Error(data.error ?? "测试失败")
      if (data.test?.ok) toast.success(`测试通过：${data.test.message}`)
      else toast.error(`测试未通过：${data.test?.message ?? "未知原因"}`)
      await reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "测试失败")
    } finally {
      setTesting(null)
    }
  }

  async function resetRow(row: ChannelRow) {
    try {
      const res = await fetch("/api/settings/channels", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keys: ROW_CLEAR_KEYS[row.id] ?? [] }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!data.ok) throw new Error(data.error ?? "恢复默认失败")
      toast.success("已清除页面覆盖，退回环境变量/默认值")
      await reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "恢复默认失败")
    }
  }

  const byId = new Map((rows ?? []).map((row) => [row.id, row]))

  return (
    <>
      <div className="flex flex-col gap-4">
        {SECTIONS.map((section) => (
          <Frame key={section.title} spacing="sm" dense className="w-full">
            <FrameHeader>
              <div className="flex min-w-0 items-center gap-2.5">
                <IconTile size="sm" aria-hidden="true">
                  <Plug />
                </IconTile>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <FrameTitle>{section.title}</FrameTitle>
                  <FrameDescription className="text-sm">
                    {section.description}
                  </FrameDescription>
                </div>
              </div>
            </FrameHeader>

            <FramePanel className="bg-card p-0! shadow-none!">
              <FieldGroup className="gap-0">
                {section.rows.map((id, index) => {
                  const row = byId.get(id)
                  if (!row) return null
                  return (
                    <SettingRow
                      key={row.id}
                      title={row.name}
                      last={index === section.rows.length - 1}
                      description={
                        <>
                          <span className="block">{row.description}</span>
                          {row.lastTest ? (
                            <span className="mt-1 block">
                              {formatTestAt(row.lastTest.at)} 探活：{row.lastTest.message}
                            </span>
                          ) : null}
                        </>
                      }
                    >
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <StatusBadge row={row} />
                        <Button
                          type="button"
                          variant="outline"
                          size="lg"
                          onClick={() => openEdit(row)}
                        >
                          编辑配置
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                type="button"
                                variant="outline"
                                size="icon-lg"
                                aria-label={`${row.name}操作`}
                              >
                                <EllipsisVerticalIcon aria-hidden="true" />
                              </Button>
                            }
                          />
                          <DropdownMenuContent align="end" className="min-w-44">
                            <DropdownMenuGroup>
                              <DropdownMenuItem onClick={() => openEdit(row)}>
                                <PencilIcon aria-hidden="true" />
                                编辑配置
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={testing === row.id}
                                onClick={() => void testRow(row)}
                              >
                                <RefreshCwIcon aria-hidden="true" />
                                {testing === row.id ? "测试中…" : "测试连通"}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem variant="destructive" onClick={() => void resetRow(row)}>
                                <Undo2Icon aria-hidden="true" />
                                恢复默认
                              </DropdownMenuItem>
                            </DropdownMenuGroup>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </SettingRow>
                  )
                })}
              </FieldGroup>
            </FramePanel>
          </Frame>
        ))}
      </div>

      <Dialog open={edit !== null} onOpenChange={(open) => !open && setEdit(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{edit ? `编辑${edit.row.name}` : ""}</DialogTitle>
            <DialogDescription>
              留空表示清除该字段的页面覆盖，退回环境变量或默认值。
            </DialogDescription>
          </DialogHeader>
          {edit ? (
            <div className="flex flex-col gap-4">
              {edit.row.fields.map((field) => {
                const value = edit.values[field.key] ?? ""
                const isModelField = edit.row.id === "llm-models"
                const manual = manualModelKeys[field.key] ?? false
                const modelsLoaded = models.status === "ready"
                const modelsAvailable = modelsLoaded && models.ids.length > 0
                const options = isModelField
                  ? modelOptionsFor(models.ids, field.value, value)
                  : []
                const showSelect =
                  isModelField &&
                  !manual &&
                  models.status !== "error" &&
                  !(modelsLoaded && models.ids.length === 0)
                const updateValue = (next: string) =>
                  setEdit((current) =>
                    current
                      ? {
                          ...current,
                          values: { ...current.values, [field.key]: next },
                        }
                      : current
                  )
                return (
                  <label key={field.key} className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium">
                      {field.label}
                      <span className="text-muted-foreground ml-2 font-normal text-xs">
                        当前：{field.masked ? field.value : field.value || "（空）"} <span aria-hidden="true" className="mx-1.5 inline-block size-1 shrink-0 rounded-full bg-muted-foreground/40" /> 来源
                        {SOURCE_TEXT[field.source]}
                      </span>
                    </span>
                    {showSelect ? (
                      <Select
                        value={value === "" ? EMPTY_MODEL_VALUE : value}
                        items={options}
                        disabled={models.status !== "ready"}
                        onValueChange={(next) =>
                          updateValue(next === EMPTY_MODEL_VALUE ? "" : String(next ?? ""))
                        }
                      >
                        <SelectTrigger aria-label={field.label} className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent
                          align="start"
                          alignItemWithTrigger={false}
                          className="min-w-(--anchor-width)!"
                        >
                          <SelectGroup>
                            {options.map((option) => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        aria-label={isModelField ? field.label : undefined}
                        value={value}
                        placeholder={field.secret && field.masked ? "留空保持不变" : field.placeholder}
                        type={field.secret ? "password" : "text"}
                        onChange={(event) => updateValue(event.target.value)}
                      />
                    )}
                    {isModelField && modelsAvailable && (showSelect || manual) ? (
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="text-muted-foreground h-auto w-fit p-0 text-xs"
                        onClick={() =>
                          setManualModelKeys((current) => ({
                            ...current,
                            [field.key]: showSelect,
                          }))
                        }
                      >
                        {showSelect ? "手动填写模型 ID" : "从列表选择"}
                      </Button>
                    ) : null}
                  </label>
                )
              })}
              {edit.row.id === "llm-gateway" &&
              edit.row.fields.some((f) => f.key === "llm.apiKey" && f.masked) &&
              (edit.values["llm.baseUrl"] ?? "").trim().replace(/\/+$/, "") !==
                (edit.row.fields.find((f) => f.key === "llm.baseUrl")?.value ?? "")
                  .trim()
                  .replace(/\/+$/, "") ? (
                <p className="text-muted-foreground text-xs">
                  修改网关地址时，请同时重新填写网关 Key，以防已存 Key 外发至新地址。
                </p>
              ) : null}
              {edit.row.id === "llm-models" && models.status === "loading" ? (
                <p className="text-muted-foreground text-xs">正在读取网关模型列表…</p>
              ) : null}
              {edit.row.id === "llm-models" && models.status === "error" ? (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p role="alert" className="text-destructive text-xs">
                    模型列表加载失败：{models.error}，可直接手动填写模型 ID。
                  </p>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto w-fit p-0 text-xs"
                    onClick={() => {
                      setModels({ status: "loading", ids: [], error: "" })
                      setModelsReload((count) => count + 1)
                    }}
                  >
                    重试
                  </Button>
                </div>
              ) : null}
              {edit.row.id === "llm-models" && models.status === "ready" && models.ids.length === 0 ? (
                <p className="text-muted-foreground text-xs">
                  网关没有返回可用模型，请手动填写模型 ID。
                </p>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>取消</DialogClose>
            <Button disabled={saving} onClick={() => void saveEdit()}>
              {saving ? "保存中…" : "保存"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
