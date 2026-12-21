"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@/components/reui/alert"
import { Badge } from "@/components/reui/badge"
import { Frame, FramePanel } from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "cn"
import {
  Check,
  EllipsisVerticalIcon,
  MailIcon,
  RefreshCwIcon,
  Trash2Icon,
} from "lucide-react"

/**
 * 偏好设置里的「邮箱（发票凭证）」区块（设计稿 mockup-pref-*，2026-12-20）。
 *
 * - 不参与偏好表单的「保存」：绑定 / 测试 / 解绑各自即时生效
 * - 每人一个发票邮箱；绑定另一地址 = 替换（服务端会清掉旧绑定与旧邮件元数据）
 * - 凭据只看不回显（接口只给 hasSecret / 状态 / 统计）
 */

interface MailProviderOption {
  id: string
  name: string
  host: string
  port: number
  auth: string
  hint: string
}

interface MailAccount {
  id: number
  provider: string
  providerName: string
  host: string
  port: number
  tls: boolean
  username: string
  hint: string
  auth: string
  bindAt: string
  lastOkAt: string
  lastError: string
  lastUid: number
  messages: number
  matched: number
}

interface MailOverviewResponse {
  ok: boolean
  error?: string
  providers?: MailProviderOption[]
  accounts?: MailAccount[]
}

interface TestResult {
  ok: boolean
  message?: string
  error?: string
}

type Busy = "" | "save" | "test" | "testSaved" | "unbind"

const FIELD_INPUT_CLASS = "h-8 rounded-lg px-3 text-xs/relaxed"

function formatSyncTime(iso: string): string {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  return sameDay ? `今天 ${hm}` : `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${hm}`
}

function StatusDot({ className }: { className: string }) {
  return <span className={cn("size-1.5 rounded-full", className)} aria-hidden="true" />
}

async function readJson(res: Response): Promise<Record<string, unknown>> {
  try {
    const data: unknown = await res.json()
    return isRecord(data) ? data : {}
  } catch {
    return {}
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

const textOf = (value: unknown, fallback = "") =>
  typeof value === "string" ? value : fallback
const numberOf = (value: unknown, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback

/** 接口响应逐字段收敛成视图类型，不做双重硬转。 */
function toProvider(value: Record<string, unknown>): MailProviderOption {
  return {
    id: textOf(value.id),
    name: textOf(value.name),
    host: textOf(value.host),
    port: numberOf(value.port),
    auth: textOf(value.auth),
    hint: textOf(value.hint),
  }
}

function toAccount(value: Record<string, unknown>): MailAccount {
  return {
    id: numberOf(value.id),
    provider: textOf(value.provider),
    providerName: textOf(value.providerName),
    host: textOf(value.host),
    port: numberOf(value.port),
    tls: value.tls === true,
    username: textOf(value.username),
    hint: textOf(value.hint),
    auth: textOf(value.auth),
    bindAt: textOf(value.bindAt),
    lastOkAt: textOf(value.lastOkAt),
    lastError: textOf(value.lastError),
    lastUid: numberOf(value.lastUid),
    messages: numberOf(value.messages),
    matched: numberOf(value.matched),
  }
}

function toOverview(data: Record<string, unknown>): MailOverviewResponse {
  const records = (value: unknown) =>
    Array.isArray(value) ? value.filter(isRecord) : []
  return {
    ok: data.ok === true,
    error: typeof data.error === "string" ? data.error : undefined,
    providers: records(data.providers).map(toProvider),
    accounts: records(data.accounts).map(toAccount),
  }
}

function toTestResult(data: Record<string, unknown>): TestResult {
  return {
    ok: data.ok === true,
    message: typeof data.message === "string" ? data.message : undefined,
    error: typeof data.error === "string" ? data.error : undefined,
  }
}

export function MailVoucherSection() {
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [providers, setProviders] = useState<MailProviderOption[]>([])
  const [account, setAccount] = useState<MailAccount | null>(null)

  const [mode, setMode] = useState<"view" | "bind">("view")
  const [providerId, setProviderId] = useState("qq")
  const [host, setHost] = useState("")
  const [port, setPort] = useState("993")
  const [username, setUsername] = useState("")
  const [secret, setSecret] = useState("")
  const [testResult, setTestResult] = useState<TestResult | null>(null)
  const [formError, setFormError] = useState("")
  const [busy, setBusy] = useState<Busy>("")
  const [confirmOpen, setConfirmOpen] = useState(false)

  const refreshTimer = useRef<number | null>(null)

  const clearRefreshTimer = useCallback(() => {
    if (refreshTimer.current != null) {
      window.clearTimeout(refreshTimer.current)
      refreshTimer.current = null
    }
  }, [])

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const res = await fetch("/api/account/mail", { cache: "no-store" })
      const data = toOverview(await readJson(res))
      if (!res.ok || !data.ok) throw new Error(data.error || "读取邮箱绑定失败")
      setProviders(data.providers ?? [])
      setAccount((data.accounts ?? [])[0] ?? null)
      setLoadError("")
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "读取邮箱绑定失败")
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    let alive = true
    fetch("/api/account/mail", { cache: "no-store" })
      .then(async (res) => {
        const data = toOverview(await readJson(res))
        if (!alive) return
        if (!res.ok || !data.ok) throw new Error(data.error || "读取邮箱绑定失败")
        setProviders(data.providers ?? [])
        setAccount((data.accounts ?? [])[0] ?? null)
        setLoadError("")
      })
      .catch((error: unknown) => {
        if (alive) setLoadError(error instanceof Error ? error.message : "读取邮箱绑定失败")
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
      clearRefreshTimer()
    }
  }, [clearRefreshTimer])

  const providerItems = providers.map((p) => ({ ...p, label: p.name, value: p.id }))
  const selectedProvider =
    providers.find((p) => p.id === providerId) ??
    providers.find((p) => p.id === "imap-custom") ??
    null
  const isCustom = providerId === "imap-custom"

  function openBind() {
    const target = account
    setProviderId(target?.provider || "qq")
    setHost(target?.host || "")
    setPort(String(target?.port || 993))
    setUsername(target?.username || "")
    setSecret("")
    setTestResult(null)
    setFormError("")
    setMode("bind")
  }

  function closeBind() {
    setMode("view")
    setTestResult(null)
    setFormError("")
    setSecret("")
    setBusy("")
  }

  function onProviderChange(next: MailProviderOption | null) {
    if (!next) return
    setProviderId(next.id)
    setHost(next.host)
    setPort(String(next.port || 993))
    setTestResult(null)
    setFormError("")
  }

  function effectiveHost(): string {
    return isCustom ? host.trim() : selectedProvider?.host || host.trim()
  }

  async function handleTestForm() {
    if (busy) return
    setFormError("")
    setTestResult(null)
    if (!username.trim()) {
      setFormError("请填写邮箱账号")
      return
    }
    if (!secret.trim()) {
      setFormError("请填写授权码 / 客户端专用密码")
      return
    }
    if (!effectiveHost()) {
      setFormError("请填写 IMAP 主机")
      return
    }
    setBusy("test")
    try {
      const res = await fetch("/api/account/mail/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: providerId,
          host: effectiveHost(),
          port: Number(port) || selectedProvider?.port || 993,
          username: username.trim(),
          secret: secret.trim(),
        }),
      })
      const data = toTestResult(await readJson(res))
      if (!res.ok && data.error) {
        setTestResult({ ok: false, message: data.error })
      } else {
        setTestResult({ ok: Boolean(data.ok), message: data.message || data.error || "" })
      }
    } catch {
      setTestResult({ ok: false, message: "网络异常，测试连接失败" })
    } finally {
      setBusy("")
    }
  }

  async function handleSave() {
    if (busy) return
    setFormError("")
    if (!username.trim()) {
      setFormError("请填写邮箱账号")
      return
    }
    if (!secret.trim()) {
      setFormError("请填写授权码 / 客户端专用密码")
      return
    }
    if (!effectiveHost()) {
      setFormError("请填写 IMAP 主机")
      return
    }
    setBusy("save")
    try {
      const res = await fetch("/api/account/mail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: providerId,
          host: effectiveHost(),
          port: Number(port) || selectedProvider?.port || 993,
          username: username.trim(),
          secret: secret.trim(),
        }),
      })
      const data = await readJson(res)
      if (!res.ok || !data.ok) {
        setFormError(typeof data.error === "string" ? data.error : "绑定失败，请稍后重试")
        return
      }
      toast.success("邮箱已绑定")
      closeBind()
      await refresh(true)
      // 绑定后服务端在后台做首次同步；稍后静默刷新一次统计。
      clearRefreshTimer()
      refreshTimer.current = window.setTimeout(() => {
        void refresh(true)
      }, 3000)
    } catch {
      setFormError("网络异常，绑定失败")
    } finally {
      setBusy("")
    }
  }

  async function handleTestSaved() {
    if (!account || busy) return
    setBusy("testSaved")
    try {
      const res = await fetch("/api/account/mail/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId: account.id }),
      })
      const data = toTestResult(await readJson(res))
      if (res.ok && data.ok) {
        toast.success(data.message || "连接正常")
      } else {
        toast.error(data.message || data.error || "连接失败")
      }
      await refresh(true)
    } catch {
      toast.error("网络异常，测试连接失败")
    } finally {
      setBusy("")
    }
  }

  async function handleUnbind() {
    if (!account || busy) return
    setBusy("unbind")
    try {
      const res = await fetch(`/api/account/mail?id=${account.id}`, { method: "DELETE" })
      const data = await readJson(res)
      if (!res.ok || !data.ok) {
        toast.error(typeof data.error === "string" ? data.error : "解绑失败，请稍后重试")
        return
      }
      toast.success("已解绑并清除邮件数据")
      setConfirmOpen(false)
      closeBind()
      await refresh(true)
    } catch {
      toast.error("网络异常，解绑失败")
    } finally {
      setBusy("")
    }
  }

  const invalid = Boolean(account?.lastError)
  const synced = Boolean(account?.lastOkAt)

  const statusBadge = !account ? (
    <Badge variant="secondary">
      <StatusDot className="bg-muted-foreground/50" />
      未绑定
    </Badge>
  ) : invalid ? (
    <Badge variant="warning-light">
      <StatusDot className="bg-warning" />
      需重新绑定
    </Badge>
  ) : synced ? (
    <Badge variant="success-light">
      <StatusDot className="bg-success" />
      已连接
    </Badge>
  ) : (
    <Badge variant="outline">
      <StatusDot className="bg-muted-foreground/50" />
      已绑定
    </Badge>
  )

  const stats = account
    ? [
        {
          label: "上次成功同步",
          value: synced
            ? formatSyncTime(account.lastOkAt)
            : invalid
              ? "—"
              : "等待首次同步",
          numeric: synced,
        },
        { label: "已拉取邮件", value: `${account.messages} 封`, numeric: true },
        { label: "匹配台账发票", value: `${account.matched} 张`, numeric: true },
      ]
    : [
        { label: "同步方式", value: "每 30 分钟只读同步（IMAP）", numeric: false },
        { label: "邮箱影响", value: "不改已读、不删邮件", numeric: false },
        { label: "数据清理", value: "解绑即清除已拉取记录", numeric: false },
      ]

  return (
    <>
      <Frame spacing="sm" dense className="w-full">
        {loading ? (
          <FramePanel className="bg-card p-0! shadow-none!">
            <p className="text-muted-foreground p-4 text-xs/relaxed">正在读取邮箱绑定…</p>
          </FramePanel>
        ) : loadError && !account ? (
          <FramePanel className="bg-card p-0! shadow-none!">
            <div className="p-4">
              <Alert variant="destructive">
                <AlertDescription className="flex flex-wrap items-center gap-2">
                  <span>{loadError}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void refresh()}
                  >
                    重试
                  </Button>
                </AlertDescription>
              </Alert>
            </div>
          </FramePanel>
        ) : (
          <>
            <FramePanel className="bg-card overflow-hidden p-0! shadow-none!">
              <div className="flex items-start gap-3.5 p-4">
                <IconTile variant="outline" className="text-muted-foreground">
                  <MailIcon aria-hidden="true" />
                </IconTile>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">发票凭证邮箱</div>
                  <p className="text-muted-foreground mt-0.5 text-xs/relaxed leading-relaxed">
                    {account
                      ? `${account.providerName} · ${account.username}`
                      : "只读连接邮箱，从邮件主题和正文提取发票号，与台账发票精确匹配。"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {statusBadge}
                  {mode === "view" ? (
                    !account ? (
                      <Button type="button" size="sm" onClick={openBind}>
                        绑定邮箱
                      </Button>
                    ) : (
                      <>
                        {invalid ? (
                          <Button type="button" size="sm" onClick={openBind}>
                            重新绑定
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy === "testSaved"}
                            onClick={() => void handleTestSaved()}
                          >
                            {busy === "testSaved" ? "测试中…" : "测试连接"}
                          </Button>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                type="button"
                                variant="outline"
                                size="icon-lg"
                                aria-label="邮箱操作"
                              >
                                <EllipsisVerticalIcon aria-hidden="true" />
                              </Button>
                            }
                          />
                          <DropdownMenuContent align="end" className="min-w-44">
                            <DropdownMenuItem onClick={openBind}>
                              <RefreshCwIcon aria-hidden="true" />
                              更换邮箱
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => setConfirmOpen(true)}
                            >
                              <Trash2Icon aria-hidden="true" />
                              解绑并清除数据
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </>
                    )
                  ) : null}
                </div>
              </div>

              {account && invalid ? (
                <div className="px-4 pb-3.5">
                  <Alert variant="destructive">
                    <AlertDescription className="text-xs/relaxed leading-relaxed">
                      授权或连接失效：{account.lastError}。请重新绑定，或到邮箱网页端更换授权码。
                    </AlertDescription>
                  </Alert>
                </div>
              ) : null}

              <div className="bg-muted/40 border-border grid grid-cols-3 border-t">
                {stats.map((stat, index) => (
                  <div
                    key={stat.label}
                    className={cn(
                      "min-w-0 px-4 py-2.5",
                      index > 0 && "border-border border-l"
                    )}
                  >
                    <span className="text-muted-foreground block text-[11px] leading-snug">
                      {stat.label}
                    </span>
                    <span
                      className={cn(
                        "mt-0.5 block truncate text-[13px] font-semibold",
                        stat.numeric && "tabular-nums"
                      )}
                      title={stat.value}
                    >
                      {stat.value}
                    </span>
                  </div>
                ))}
              </div>
            </FramePanel>

            {mode === "bind" ? (
              <FramePanel className="bg-card p-0! shadow-none!">
                <div
                  role="group"
                  aria-label={account ? "更换发票邮箱" : "绑定发票邮箱"}
                  className="flex flex-col gap-3 p-4"
                  onKeyDown={(event) => {
                    // 外层是偏好表单：这里按回车不能触发整页「保存」。
                    if (event.key === "Enter") event.preventDefault()
                  }}
                >
                  <div>
                    <div className="text-[13px] font-semibold">
                      {account ? "更换发票邮箱" : "绑定发票邮箱"}
                    </div>
                    <p className="text-muted-foreground mt-0.5 text-xs/relaxed leading-relaxed">
                      授权码只加密保存在本机，接口不回显；可随时解绑并清除已拉取记录。
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <label
                        htmlFor="mail-provider"
                        className="text-muted-foreground text-xs font-medium"
                      >
                        邮箱类型
                      </label>
                      <Select
                        value={providerItems.find((p) => p.id === providerId) ?? null}
                        onValueChange={onProviderChange}
                        items={providerItems}
                        isItemEqualToValue={(a, b) => a.id === b.id}
                        modal={false}
                      >
                        <SelectTrigger
                          id="mail-provider"
                          className="h-8 w-full gap-2 rounded-lg border border-input px-3 text-xs/relaxed font-normal shadow-none"
                        >
                          <SelectValue placeholder="选择邮箱类型">
                            {(item: MailProviderOption | null) => item?.name ?? "选择邮箱类型"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent
                          align="start"
                          alignItemWithTrigger={false}
                          side="bottom"
                          sideOffset={4}
                        >
                          <SelectGroup>
                            {providers.map((option) => (
                              <SelectItem
                                key={option.id}
                                value={option}
                                className="rounded-sm py-1.5 pr-8 pl-2.5"
                              >
                                {option.name}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </div>

                    {isCustom ? (
                      <>
                        <div className="flex min-w-0 flex-col gap-1.5">
                          <label
                            htmlFor="mail-host"
                            className="text-muted-foreground text-xs font-medium"
                          >
                            IMAP 主机
                          </label>
                          <Input
                            id="mail-host"
                            value={host}
                            onChange={(event) => setHost(event.target.value)}
                            placeholder="imap.example.com"
                            className={FIELD_INPUT_CLASS}
                            autoComplete="off"
                          />
                        </div>
                        <div className="flex min-w-0 flex-col gap-1.5">
                          <label
                            htmlFor="mail-port"
                            className="text-muted-foreground text-xs font-medium"
                          >
                            端口
                          </label>
                          <Input
                            id="mail-port"
                            value={port}
                            onChange={(event) => setPort(event.target.value.replace(/[^\d]/g, ""))}
                            placeholder="993"
                            inputMode="numeric"
                            className={FIELD_INPUT_CLASS}
                            autoComplete="off"
                          />
                        </div>
                      </>
                    ) : null}

                    <div className="flex min-w-0 flex-col gap-1.5">
                      <label
                        htmlFor="mail-username"
                        className="text-muted-foreground text-xs font-medium"
                      >
                        邮箱账号
                      </label>
                      <Input
                        id="mail-username"
                        value={username}
                        onChange={(event) => {
                          setUsername(event.target.value)
                          setTestResult(null)
                          setFormError("")
                        }}
                        placeholder="name@qq.com"
                        className={FIELD_INPUT_CLASS}
                        autoComplete="off"
                      />
                    </div>

                    <div className="flex min-w-0 flex-col gap-1.5">
                      <label
                        htmlFor="mail-secret"
                        className="text-muted-foreground text-xs font-medium"
                      >
                        授权码
                      </label>
                      <Input
                        id="mail-secret"
                        type="password"
                        value={secret}
                        onChange={(event) => {
                          setSecret(event.target.value)
                          setTestResult(null)
                          setFormError("")
                        }}
                        placeholder="16 位授权码（不是邮箱登录密码）"
                        className={FIELD_INPUT_CLASS}
                        autoComplete="new-password"
                      />
                    </div>
                  </div>

                  {selectedProvider?.hint ? (
                    <p className="text-muted-foreground text-xs/relaxed leading-relaxed">
                      {selectedProvider.hint}
                    </p>
                  ) : null}

                  {testResult ? (
                    <Alert variant={testResult.ok ? "success" : "destructive"}>
                      <AlertDescription className="flex items-start gap-1.5 text-xs/relaxed leading-relaxed">
                        {testResult.ok ? (
                          <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                        ) : null}
                        <span className="min-w-0 break-all">
                          {testResult.ok
                            ? testResult.message || "连接成功"
                            : testResult.message || "连接失败"}
                        </span>
                      </AlertDescription>
                    </Alert>
                  ) : null}
                  {formError ? (
                    <Alert variant="destructive">
                      <AlertDescription className="text-xs/relaxed">{formError}</AlertDescription>
                    </Alert>
                  ) : null}

                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={closeBind}
                      disabled={busy !== ""}
                    >
                      取消
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleTestForm()}
                      disabled={busy !== ""}
                    >
                      {busy === "test" ? "测试中…" : "测试连接"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleSave()}
                      disabled={busy !== ""}
                    >
                      {busy === "save" ? "保存中…" : "保存并绑定"}
                    </Button>
                  </div>
                </div>
              </FramePanel>
            ) : null}
          </>
        )}
      </Frame>

      <AlertDialog
        open={confirmOpen}
        onOpenChange={(next) => {
          if (busy !== "unbind") setConfirmOpen(next)
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>解绑邮箱并清除数据？</AlertDialogTitle>
            <AlertDialogDescription>
              将删除
              <span className="text-foreground font-medium"> {account?.username} </span>
              已拉取的邮件元数据（发票匹配结果一并失效）；不会影响邮箱本身的邮件和状态。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy === "unbind"}>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={busy === "unbind"}
              onClick={(event) => {
                event.preventDefault()
                void handleUnbind()
              }}
            >
              {busy === "unbind" ? "解绑中…" : "解绑"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
