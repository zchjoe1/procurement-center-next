"use client"

import { useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { cn } from "cn"
import { toast } from "sonner"

import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteEmpty,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
  AutocompleteTrigger,
} from "@/components/reui/autocomplete"
import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import {
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
} from "@/components/reui/timeline"
import { Button } from "@/components/ui/button"
import { GradeBadge } from "@/features/suppliers/grade-badge"
import { candidateMaterialKeys } from "@/lib/supplier-grade-normalize"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  ChevronDown,
  CircleDollarSign,
  ClipboardCheck,
  FileClock,
  FileText,
  IdCard,
  MapPin,
  Package,
  Plus,
  ReceiptText,
  ShieldCheck,
  Download,
  Trash2,
} from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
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

import { SHEET_BODY } from "@/components/sheet-chrome"
import { KPI_TONE, type KpiTone } from "@/features/suppliers/supplier-kpi-tone"
import { supplierMaterialList } from "@/features/suppliers/supplier-materials"
import type { AuditEvent, SupplierSaved } from "./data-types"
import { SupplierEditForm } from "./supplier-edit-form"
import { SupplierDocUploadDialog } from "./supplier-doc-upload-dialog"

/**
 * 供应商抽屉正文：四个页签（基本信息 / 资质 / 考察 / 建档），
 * 每页内容装进盯盘材料同款 Frame 卡片。
 *
 * 数据全部来自真库：supplier（基本信息与建档）、supplier_doc（资质页签内按
 * docKind 分「资质证件 cert」与「过程资料 survey」两卡展示；统计、预警、合格率
 * 仍只算 cert，与资质页同口径）、supplier_visit（考察）、purchase_invoice（今年
 * 供货金额，按会计期间汇总，价税合计）。空值写「未填写」，不写 None。
 */

const TABS = [
  { value: "profile", label: "基本信息" },
  { value: "certs", label: "资质" },
  { value: "visits", label: "考察" },
  { value: "record", label: "建档" },
] as const

/** 分 → 万元整数（四舍五入），全站金额统一口径。 */
const WAN = 100 * 10000
function wanOf(cents: number) {
  return Math.round(cents / WAN).toLocaleString("zh-CN")
}

/**
 * KPI 金额显示：≥1 万元按万取整；不足 1 万元按元显示，
 * 避免 4,524 元这种小额被四舍五入成「0 万元」。
 */
function amountOf(cents: number): { value: string; unit: string } {
  if (cents >= WAN) return { value: wanOf(cents), unit: "万元" }
  const yuan = cents / 100
  const value = Number.isInteger(yuan)
    ? yuan.toLocaleString("zh-CN")
    : yuan.toLocaleString("zh-CN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
  return { value, unit: "元" }
}

export function DesignationBadge({ designated }: { designated: string }) {
  return designated === "已定点" ? (
    <Badge variant="success-light">已定点</Badge>
  ) : (
    <Badge variant="warning-light">非定点</Badge>
  )
}

function orEmpty(value: string) {
  const trimmed = (value ?? "").trim()
  return trimmed && trimmed !== "—" ? trimmed : "未填写"
}

function dayOf(value: string) {
  const text = (value ?? "").trim()
  return text ? text.slice(0, 10) : "未记录"
}

const FACT_GRID =
  "grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-sm"

/** 质量等级 → 卡色：A 绿、B 琥珀、C 红、未分级灰。 */
function gradeTone(grade: string): KpiTone {
  if (grade === "A级") return "success"
  if (grade === "B级") return "warning"
  if (grade === "C级") return "destructive"
  return "muted"
}

/** 抽屉顶部三张 KPI 卡：与供应商页 KPI 同一套 Frame 外壳与字号阶梯。 */
function KpiCard({
  label,
  icon,
  value,
  tone,
  className,
  details,
  detailsLabel,
  children,
}: {
  label: string
  icon: ReactNode
  value: ReactNode
  tone: KpiTone
  className?: string
  /** 有值时整张卡是 Popover 触发器，点开看明细（材料清单 / 近 5 年供货额）。 */
  details?: ReactNode
  detailsLabel?: string
  children: ReactNode
}) {
  const style = KPI_TONE[tone]
  const panel = (
    <FramePanel
      className={cn(
        "flex h-full min-h-21 flex-col gap-2 px-3.5 py-3",
        style.panel
      )}
    >
      <span className="text-foreground/70 flex items-center gap-2 text-xs">
        <IconTile variant="soft" size="xs" className={style.tile}>
          {icon}
        </IconTile>
        {label}
        {details ? (
          <ChevronDown
            aria-hidden="true"
            className="text-muted-foreground ml-auto size-3.5"
          />
        ) : null}
      </span>
      <span
        className={cn(
          "text-xl leading-none font-semibold tracking-tight tabular-nums",
          style.ink
        )}
      >
        {value}
      </span>
      <div className="text-foreground/70 mt-auto min-w-0 text-xs leading-5 tabular-nums">
        {children}
      </div>
    </FramePanel>
  )

  if (!details) {
    return (
      <Frame dense className={className}>
        {panel}
      </Frame>
    )
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={detailsLabel}
            className={cn(
              "group block h-full w-full min-w-0 rounded-none text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              className
            )}
          />
        }
      >
        <Frame dense className="h-full">
          {panel}
        </Frame>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        {details}
      </PopoverContent>
    </Popover>
  )
}

function Unit({ children }: { children: ReactNode }) {
  return (
    <span className="ml-0.5 align-baseline text-sm font-medium">{children}</span>
  )
}

export function SupplierSheetBody({
  event,
  editing = false,
  canEditSupplier = false,
  onSaved,
  onRefresh,
  onCancel,
}: {
  event: AuditEvent
  /** 编辑态：第一批 5 个字段的表单替换整个页签区。 */
  editing?: boolean
  /** 是否显示资质上传入口（写操作试点，仅 admin）。 */
  canEditSupplier?: boolean
  onSaved?: (updated: SupplierSaved) => void
  /** 证件或开票抬头别名变更后通知上层刷新本家事件快照。 */
  onRefresh?: () => Promise<void> | void
  onCancel?: () => void
}) {
  const supplier = event.supplier
  const router = useRouter()
  const [tab, setTab] = useState<string>("profile")
  const [materialExpanded, setMaterialExpanded] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<{
    id: number
    label: string
  } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [aliases, setAliases] = useState<
    { id: number; alias: string; cents: number; docs: number }[]
  >([])
  const [aliasCandidates, setAliasCandidates] = useState<
    { name: string; cents: number; docs: number; hasProfile: boolean }[]
  >([])
  const [aliasText, setAliasText] = useState("")
  const [aliasOpen, setAliasOpen] = useState(false)
  const [aliasBusy, setAliasBusy] = useState(false)
  const [aliasLoaded, setAliasLoaded] = useState(false)
  const [aliasRefreshKey, setAliasRefreshKey] = useState(0)
  const [pendingAlias, setPendingAlias] = useState<{
    name: string
    cents: number
    docs: number
  } | null>(null)
  const supplierId = supplier?.id
  const aliasMatches = aliasCandidates
    .filter((item) => {
      const q = aliasText.trim()
      return !q || item.name.includes(q)
    })
    .slice(0, 30)

  useEffect(() => {
    if (!canEditSupplier || !supplierId) return
    let cancelled = false
    fetch(`/api/suppliers/${supplierId}/aliases`)
      .then((res) => res.json().catch(() => null))
      .then((data: {
        ok?: boolean
        aliases?: { id: number; alias: string; cents: number; docs: number }[]
        candidates?: { name: string; cents: number; docs: number; hasProfile: boolean }[]
      } | null) => {
        if (cancelled || !data?.ok) return
        setAliases(data.aliases ?? [])
        setAliasCandidates(data.candidates ?? [])
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setAliasLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [canEditSupplier, supplierId, aliasRefreshKey])

  function requestAlias(name: string) {
    const trimmed = name.trim()
    if (!supplier || !trimmed) return
    const candidate = aliasCandidates.find((item) => item.name === trimmed)
    if (candidate?.hasProfile) {
      setPendingAlias(candidate)
      return
    }
    if (candidate) {
      void submitAlias(trimmed)
      return
    }
    // 近三年发票中无此抬头：确认后仍绑定，后续出现该抬头发票时自动并入
    setPendingAlias({ name: trimmed, cents: 0, docs: 0 })
  }

  async function submitAlias(alias: string) {
    if (!supplier) return
    setAliasBusy(true)
    try {
      const res = await fetch(`/api/suppliers/${supplier.id}/aliases`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ alias }),
      })
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null
      if (!res.ok || !data?.ok) throw new Error(data?.error || "关联失败")
      toast.success("已关联开票抬头")
      setPendingAlias(null)
      setAliasText("")
      setAliasOpen(false)
      setAliasRefreshKey((key) => key + 1)
      await onRefresh?.()
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "关联失败")
    } finally {
      setAliasBusy(false)
    }
  }

  async function removeAlias(aliasId: number) {
    if (!supplier) return
    setAliasBusy(true)
    try {
      const res = await fetch(
        `/api/suppliers/${supplier.id}/aliases?aliasId=${aliasId}`,
        { method: "DELETE" }
      )
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null
      if (!res.ok || !data?.ok) throw new Error(data?.error || "解除关联失败")
      toast.success("已解除抬头关联")
      setAliasRefreshKey((key) => key + 1)
      await onRefresh?.()
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "解除关联失败")
    } finally {
      setAliasBusy(false)
    }
  }

  function aliasAmountLabel(cents: number) {
    const formatted = cents > 0 ? amountOf(cents) : null
    return formatted ? `${formatted.value}${formatted.unit}` : "—"
  }

  if (!supplier) return null

  /** 删除资质证件：记录 + 自身文件由接口处理（每证一文件，无共用原件）。 */
  async function confirmDeleteCert() {
    if (!pendingDelete || !supplier) return
    setDeleting(true)
    try {
      const res = await fetch(
        `/api/suppliers/${supplier.id}/docs/${pendingDelete.id}`,
        { method: "DELETE" }
      )
      const payload = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !payload.ok) {
        throw new Error(payload.error || "删除失败")
      }
      toast.success(`已删除 ${pendingDelete.label}`)
      setPendingDelete(null)
      await onRefresh?.()
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败")
    } finally {
      setDeleting(false)
    }
  }

  const certs = supplier.certs ?? []
  const surveys = supplier.surveys ?? []
  const visits = supplier.visits ?? []
  const expiredCount = certs.filter((cert) => cert.expired).length
  const dueSoonCount = certs.filter((cert) => cert.expiring && !cert.expired).length
  const latestVisit = visits.reduce(
    (latest, visit) => (visit.visitDate > latest ? visit.visitDate : latest),
    ""
  )
  const year = new Date().getFullYear()
  const supplyCents = supplier.yearSupplyCents ?? 0
  const invoiceCount = supplier.yearInvoiceCount ?? 0
  const hasSupply = invoiceCount > 0
  const { items: materialList, fromInvoice: materialFromInvoice } =
    supplierMaterialList(supplier.materials, supplier.yearMaterials)
  const materialNote =
    materialList.length === 0
      ? "未登记供货物资"
      : `${materialFromInvoice ? "近 5 年" : "档案登记"} · ${materialList[0]}${
          materialList.length > 1 ? " 等" : ""
        }`
  const materialTitle =
    materialList.length === 0
      ? undefined
      : `${materialFromInvoice ? "近 5 年供应材料" : "档案供货物资"}：${materialList.join("、")}`
  const amount = hasSupply ? amountOf(supplyCents) : null
  const validCertCount = certs.filter((cert) => !cert.expired).length
  const yearTotals = supplier.yearTotals ?? []
  const historicalTotals = yearTotals.some((item) => item.cents > 0)
  const amountDetails = historicalTotals ? (
    <>
      <PopoverHeader>
        <PopoverTitle>近 5 年供货额</PopoverTitle>
        <PopoverDescription>采购发票价税合计 · 按会计期间汇总</PopoverDescription>
      </PopoverHeader>
      <dl className="flex flex-col gap-1.5">
        {yearTotals.map((item) => {
          const formatted = item.cents > 0 ? amountOf(item.cents) : null
          return (
            <div
              key={item.year}
              className="flex items-baseline justify-between gap-4"
            >
              <dt className="text-muted-foreground tabular-nums">
                {item.year} 年
              </dt>
              <dd className="font-medium tabular-nums">
                {formatted ? (
                  <>
                    {formatted.value}
                    <Unit>{formatted.unit}</Unit>
                  </>
                ) : (
                  "—"
                )}
              </dd>
            </div>
          )
        })}
      </dl>
    </>
  ) : undefined
  const materialAmounts = supplier.yearMaterialAmounts ?? []
  const materialEntries =
    materialAmounts.length > 0
      ? materialAmounts
      : materialList.map((name) => ({ name, cents: 0 }))
  const materialGradeMap = supplier.materialGrades ?? {}
  const materialGradeEntries = materialList.map((name) => {
    let grade: string | null = null
    for (const key of candidateMaterialKeys(name)) {
      if (materialGradeMap[key]) {
        grade = materialGradeMap[key].grade
        break
      }
    }
    return { name, grade }
  })
  const gradedMaterialCount = materialGradeEntries.filter((e) => e.grade).length
  const gradeCounts: Record<"A" | "B" | "C", number> = { A: 0, B: 0, C: 0 }
  for (const item of materialGradeEntries) {
    if (item.grade === "A" || item.grade === "B" || item.grade === "C") {
      gradeCounts[item.grade] += 1
    }
  }
  const gradeDistribution = (["A", "B", "C"] as const)
    .filter((g) => gradeCounts[g] > 0)
    .map((g) => `${g}${gradeCounts[g]}`)
    .join(" ")
  /** 卡片底色按短板取色：有材料等级时取最差档，无等级时回退主体等级。 */
  const qualityToneGrade =
    gradeCounts.C > 0
      ? "C级"
      : gradeCounts.B > 0
        ? "B级"
        : gradeCounts.A > 0
          ? "A级"
          : supplier.grade
  const visibleMaterialGrades = materialExpanded
    ? materialGradeEntries
    : materialGradeEntries.slice(0, 8)
  const materialDetails =
    materialEntries.length > 0 ? (
      <>
        <PopoverHeader>
          <PopoverTitle>
            {materialFromInvoice ? "近 5 年供应材料" : "档案供货物资"}
          </PopoverTitle>
          <PopoverDescription>
            {materialFromInvoice
              ? "采购发票按材料汇总 · 价税合计"
              : "档案登记，暂无采购发票"}
          </PopoverDescription>
        </PopoverHeader>
        <ul className="no-scrollbar flex max-h-64 flex-col gap-1.5 overflow-y-auto">
          {materialEntries.map((item) => {
            const formatted = item.cents > 0 ? amountOf(item.cents) : null
            return (
              <li
                key={item.name}
                className="flex items-baseline justify-between gap-3"
              >
                <span className="min-w-0 truncate" title={item.name}>
                  {item.name}
                </span>
                {formatted ? (
                  <span className="shrink-0 font-medium tabular-nums">
                    {formatted.value}
                    <Unit>{formatted.unit}</Unit>
                  </span>
                ) : null}
              </li>
            )
          })}
        </ul>
      </>
    ) : undefined

  if (editing) {
    return (
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
        <SupplierEditForm
          supplier={supplier}
          onSaved={onSaved ?? (() => {})}
          onCancel={onCancel ?? (() => {})}
        />
      </div>
    )
  }

  return (
    <>
      <Tabs
        value={tab}
        onValueChange={setTab}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <div className="@container flex shrink-0 flex-col gap-3 px-5 pt-3.5">
          <div className="grid grid-cols-2 gap-2.5 @[440px]:grid-cols-3">
            <KpiCard
              label="供应金额"
              icon={<CircleDollarSign />}
              tone="info"
              details={amountDetails}
              detailsLabel="查看近 5 年供货额"
              className="col-span-2 @[440px]:col-span-1"
              value={
                amount ? (
                  <>
                    {amount.value}
                    <Unit>{amount.unit}</Unit>
                  </>
                ) : (
                  "—"
                )
              }
            >
              {hasSupply
                ? `${year} 年 · ${invoiceCount} 张发票`
                : `${year} 年暂无采购发票`}
            </KpiCard>
            <KpiCard
              label="供应材料"
              icon={<Package />}
              tone="warning"
              details={materialDetails}
              detailsLabel="查看供应材料明细"
              value={
                materialList.length > 0 ? (
                  <>
                    {materialList.length}
                    <Unit>种</Unit>
                  </>
                ) : (
                  "—"
                )
              }
            >
              <span className="block truncate" title={materialTitle}>
                {materialNote}
              </span>
            </KpiCard>
            <KpiCard
              label="供应质量"
              icon={<ShieldCheck />}
              tone={gradeTone(qualityToneGrade)}
              value={gradeDistribution || supplier.grade}
            >
              {supplier.designated} · 有效资质 {validCertCount} 张
            </KpiCard>
          </div>
          <TabsList className="w-full">
            {TABS.map((item) => (
              <TabsTrigger key={item.value} value={item.value}>
                {item.label}
                {item.value === "certs" && certs.length > 0 ? (
                  <Badge
                    variant="outline"
                    size="sm"
                    radius="full"
                    className="tabular-nums"
                  >
                    {certs.length}
                  </Badge>
                ) : null}
                {item.value === "visits" && visits.length > 0 ? (
                  <Badge
                    variant="outline"
                    size="sm"
                    radius="full"
                    className="tabular-nums"
                  >
                    {visits.length}
                  </Badge>
                ) : null}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <div className={SHEET_BODY}>
          <div className="flex flex-col gap-5 px-5 py-5">
            <TabsContent value="profile">
              <div className="flex flex-col gap-5">
                <Frame dense spacing="sm" className="min-w-0">
                  <FrameHeader>
                    <div className="flex min-w-0 items-center gap-2.5">
                      <IconTile size="sm" aria-hidden="true">
                        <IdCard />
                      </IconTile>
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <FrameTitle>供应商档案</FrameTitle>
                        <FrameDescription className="text-xs">
                          供应材料与联系方式
                        </FrameDescription>
                      </div>
                    </div>
                  </FrameHeader>
                  <FramePanel className="flex flex-col gap-3">
                    <section className="border-border min-w-0 rounded-lg border px-3.5 py-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm font-semibold">供应材料</span>
                        <span className="text-muted-foreground text-xs">
                          {materialFromInvoice ? "近 5 年发票" : "档案登记"}
                          {gradedMaterialCount > 0
                            ? ` · 已定级 ${gradedMaterialCount} / ${materialGradeEntries.length} 种`
                            : ""}
                        </span>
                      </div>
                      {materialGradeEntries.length > 0 ? (
                        <>
                          <ul className="mt-1.5 flex flex-col">
                            {visibleMaterialGrades.map((item) => (
                              <li
                                key={item.name}
                                className="border-border flex items-center justify-between gap-3 border-t py-1.5 text-sm first:border-t-0"
                              >
                                <span className="min-w-0 truncate" title={item.name}>
                                  {item.name}
                                </span>
                                {item.grade ? (
                                  <span className="shrink-0">
                                    <GradeBadge grade={`${item.grade}级`} />
                                  </span>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                          {materialGradeEntries.length > 8 ? (
                            <button
                              type="button"
                              onClick={() => setMaterialExpanded((v) => !v)}
                              className="text-muted-foreground hover:text-foreground mt-1.5 text-xs underline"
                            >
                              {materialExpanded
                                ? "收起"
                                : `展开全部 ${materialGradeEntries.length} 种`}
                            </button>
                          ) : null}
                        </>
                      ) : (
                        <p className="text-muted-foreground mt-1.5 text-sm">
                          未填写
                        </p>
                      )}
                    </section>
                    <dl className={FACT_GRID}>
                      {[
                        { label: "联系人", value: orEmpty(supplier.contact) },
                        { label: "电话", value: orEmpty(supplier.phone) },
                        { label: "地址", value: orEmpty(supplier.address) },
                      ].map((fact) => (
                        <div key={fact.label} className="contents">
                          <dt className="text-muted-foreground">{fact.label}</dt>
                          <dd className="flex min-w-0 items-center leading-5">
                            {fact.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </FramePanel>
                </Frame>
                {canEditSupplier ? (
                  <>
                  <Frame dense spacing="sm" className="min-w-0">
                    <FrameHeader>
                      <div className="flex min-w-0 items-center gap-2.5">
                        <IconTile size="sm" aria-hidden="true">
                          <ReceiptText />
                        </IconTile>
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <FrameTitle>关联开票抬头</FrameTitle>
                          <FrameDescription className="text-xs">
                            母公司与代理/销售公司的发票抬头；绑定后金额、材料、张数并入本供应商
                          </FrameDescription>
                        </div>
                      </div>
                    </FrameHeader>
                    <FramePanel className="flex flex-col gap-3">
                      {aliases.length > 0 ? (
                        <ul className="divide-border flex flex-col divide-y">
                          {aliases.map((item) => (
                            <li
                              key={item.id}
                              className="flex items-center gap-2 py-1.5 first:pt-0 last:pb-0"
                            >
                              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                                <span
                                  className="truncate text-xs"
                                  title={item.alias}
                                >
                                  {item.alias}
                                </span>
                                {item.docs > 0 ? (
                                  <span className="text-muted-foreground text-[11px] tabular-nums">
                                    近三年 {aliasAmountLabel(item.cents)} · {item.docs} 张
                                  </span>
                                ) : null}
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground hover:text-destructive size-7"
                                aria-label={`解除关联 ${item.alias}`}
                                disabled={aliasBusy}
                                onClick={() => void removeAlias(item.id)}
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </Button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-muted-foreground text-xs">
                          {aliasLoaded
                            ? "还没有关联的开票抬头"
                            : "正在读取已关联抬头…"}
                        </p>
                      )}
                      <div className="flex flex-col gap-2 @[380px]:flex-row @[380px]:items-center">
                        <div className="relative w-full min-w-0 @[380px]:flex-1">
                          <Autocomplete
                            items={aliasMatches}
                            filter={null}
                            value={aliasText}
                            onValueChange={(value) => {
                              setAliasText(value)
                              setAliasOpen(true)
                            }}
                            open={aliasOpen && aliasCandidates.length > 0}
                            onOpenChange={setAliasOpen}
                            disabled={aliasBusy}
                            openOnInputClick
                            itemToStringValue={(item: { name: string; cents: number; docs: number; hasProfile: boolean }) => item.name}
                          >
                            <AutocompleteInput
                              placeholder="输入或选择开票抬头"
                              aria-label="输入或选择开票抬头"
                              maxLength={120}
                              disabled={aliasBusy}
                              onClick={() => setAliasOpen(true)}
                              className="border-border bg-card h-8 w-full min-w-0 pe-8 text-xs"
                            />
                            <AutocompleteTrigger
                              aria-label="展开开票抬头候选"
                              className="text-muted-foreground end-2"
                            />
                            <AutocompleteContent
                              side="top"
                              align="start"
                              className="p-0"
                            >
                              <AutocompleteEmpty className="p-2 text-xs">
                                无匹配抬头，可直接点「关联」新增
                              </AutocompleteEmpty>
                              <AutocompleteList scrollAreaClassName="max-h-56">
                                {(item) => (
                                  <AutocompleteItem
                                    key={item.name}
                                    value={item}
                                    onClick={() => {
                                      setAliasText(item.name)
                                      setAliasOpen(false)
                                      requestAlias(item.name)
                                    }}
                                    className="gap-2 rounded-sm px-2 py-1.5 text-left text-xs"
                                  >
                                    <span className="min-w-0 flex-1 truncate">
                                      {item.name}
                                    </span>
                                    <span className="text-muted-foreground shrink-0 tabular-nums">
                                      {aliasAmountLabel(item.cents)}
                                      {item.hasProfile ? "（已有档案）" : ""}
                                    </span>
                                  </AutocompleteItem>
                                )}
                              </AutocompleteList>
                            </AutocompleteContent>
                          </Autocomplete>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 shrink-0"
                          disabled={!aliasText.trim() || aliasBusy}
                          onClick={() => {
                            setAliasOpen(false)
                            requestAlias(aliasText)
                          }}
                        >
                          关联到这个供应商
                        </Button>
                      </div>
                      {aliasLoaded && aliasCandidates.length === 0 ? (
                        <p className="text-muted-foreground text-xs">
                          近三年开票抬头均已关联或与本供应商同名。
                        </p>
                      ) : null}
                    </FramePanel>
                  </Frame>
                  <AlertDialog
                    open={pendingAlias !== null}
                    onOpenChange={(open) => {
                      if (!open && !aliasBusy) setPendingAlias(null)
                    }}
                  >
                    <AlertDialogContent size="sm">
                      <AlertDialogHeader>
                        <AlertDialogTitle>
                          {pendingAlias?.docs
                            ? "合并已有档案的开票抬头？"
                            : "关联这个开票抬头？"}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                          将{" "}
                          <span className="text-foreground font-medium">
                            {pendingAlias?.name}
                          </span>{" "}
                          {pendingAlias?.docs ? (
                            <>
                              近三年 {aliasAmountLabel(pendingAlias.cents)} ·{" "}
                              {pendingAlias.docs} 张发票并入「{supplier.name}
                              」。该抬头原档案的采购金额、材料与张数会同步扣减，双方统计口径都会变化。
                            </>
                          ) : (
                            <>
                              并入「{supplier.name}」。近三年发票中没有该抬头，关联后暂无金额并入；后续出现该抬头发票时会自动并入本供应商。
                            </>
                          )}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={aliasBusy}>
                          取消
                        </AlertDialogCancel>
                        <AlertDialogAction
                          variant="destructive"
                          disabled={aliasBusy}
                          onClick={() => {
                            if (pendingAlias) void submitAlias(pendingAlias.name)
                          }}
                        >
                          {pendingAlias?.docs ? "确认并入" : "确认关联"}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                  </>
                ) : null}
              </div>
            </TabsContent>

            <TabsContent value="certs">
              <Frame dense spacing="sm" className="min-w-0">
                <FrameHeader className="flex-row flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <IconTile size="sm" aria-hidden="true">
                      <ShieldCheck />
                    </IconTile>
                    <div className="flex min-w-0 flex-col gap-(--frame-panel-header-gap)">
                      <FrameTitle>资质证件</FrameTitle>
                      <FrameDescription className="text-xs">
                        {certs.length === 0
                          ? "暂无未被替代的证件"
                          : `共 ${certs.length} 张 · 已过期 ${expiredCount} 张 · 30 天内到期 ${dueSoonCount} 张`}
                      </FrameDescription>
                    </div>
                  </div>
                  {canEditSupplier ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setUploadOpen(true)}
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                      上传资料
                    </Button>
                  ) : null}
                </FrameHeader>
                <FramePanel>
                  {certs.length === 0 ? (
                    <Empty className="py-8">
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <FileText />
                        </EmptyMedia>
                        <EmptyTitle>还没有资质证件</EmptyTitle>
                        <EmptyDescription>
                          该供应商在 supplier_doc 里没有未被替代的 cert 证件。
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : (
                    <ul className="flex flex-col divide-y">
                      {certs.map((cert) => (
                        <li
                          key={cert.id}
                          className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-2.5 first:pt-0 last:pb-0 sm:flex sm:flex-wrap sm:gap-y-1"
                        >
                          <span className="col-start-1 row-start-1 min-w-0 text-sm break-words sm:flex-1">
                            {cert.name || cert.type || "资质"}
                          </span>
                          <span className="text-muted-foreground col-start-1 row-start-2 text-xs tabular-nums">
                            {cert.expiryDate ? `至 ${dayOf(cert.expiryDate)}` : "无到期日"}
                          </span>
                          <div className="col-start-2 row-start-1 justify-self-end sm:contents">
                            {cert.expired ? (
                              <Badge variant="destructive-light">已过期</Badge>
                            ) : cert.expiring ? (
                              <Badge variant="warning-light">30 天内到期</Badge>
                            ) : (
                              <Badge variant="success-light">有效</Badge>
                            )}
                          </div>
                          <div className="col-start-2 row-start-2 flex shrink-0 items-center justify-self-end gap-1.5 sm:contents">
                            {cert.filename ? (
                              <>
                                <a
                                  href={`/api/suppliers/${supplier.id}/docs/${cert.id}/file`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="border-border text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring inline-flex size-7 shrink-0 items-center justify-center border transition-colors focus-visible:ring-2 focus-visible:outline-none"
                                  aria-label={`查看 ${cert.name || cert.type || "证件"} 原件`}
                                  title="查看原件"
                                >
                                  <FileText className="size-3.5" aria-hidden="true" />
                                </a>
                                <a
                                  href={`/api/suppliers/${supplier.id}/docs/${cert.id}/file?download=1`}
                                  className="border-border text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring inline-flex size-7 shrink-0 items-center justify-center border transition-colors focus-visible:ring-2 focus-visible:outline-none"
                                  aria-label={`下载 ${cert.name || cert.type || "证件"}`}
                                  title="下载原件"
                                >
                                  <Download className="size-3.5" aria-hidden="true" />
                                </a>
                              </>
                            ) : null}
                            {canEditSupplier ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground hover:text-destructive border-border size-7 border"
                                aria-label={`删除 ${cert.name || cert.type || "证件"}`}
                                onClick={() =>
                                  setPendingDelete({
                                    id: cert.id,
                                    label: cert.name || cert.type || "证件",
                                  })
                                }
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </Button>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  <AlertDialog
                    open={pendingDelete !== null}
                    onOpenChange={(open) => {
                      if (!open && !deleting) setPendingDelete(null)
                    }}
                  >
                    <AlertDialogContent size="sm">
                      <AlertDialogHeader>
                        <AlertDialogTitle>删除这份资料？</AlertDialogTitle>
                        <AlertDialogDescription>
                          将删除{" "}
                          <span className="text-foreground font-medium">
                            {pendingDelete?.label}
                          </span>{" "}
                          的记录及其原件文件，此操作不可撤销。
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleting}>取消</AlertDialogCancel>
                        <AlertDialogAction
                          variant="destructive"
                          disabled={deleting}
                          onClick={confirmDeleteCert}
                        >
                          确认删除
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </FramePanel>
              </Frame>

              {surveys.length > 0 ? (
                <Frame dense spacing="sm" className="min-w-0">
                  <FrameHeader className="flex-row flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <IconTile size="sm" aria-hidden="true">
                        <ClipboardCheck />
                      </IconTile>
                      <div className="flex min-w-0 flex-col gap-(--frame-panel-header-gap)">
                        <FrameTitle>过程资料</FrameTitle>
                        <FrameDescription className="text-xs">
                          共 {surveys.length} 份 · 调查表 / 考察报告等，不参与证书统计
                        </FrameDescription>
                      </div>
                    </div>
                  </FrameHeader>
                  <FramePanel>
                    <ul className="flex flex-col divide-y">
                      {surveys.map((doc) => (
                        <li
                          key={doc.id}
                          className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-2.5 first:pt-0 last:pb-0 sm:flex sm:flex-wrap sm:gap-y-1"
                        >
                          <span className="col-start-1 row-start-1 min-w-0 text-sm break-words sm:flex-1">
                            {doc.name}
                          </span>
                          <div className="col-start-2 row-start-1 justify-self-end sm:contents">
                            <Badge variant="secondary">过程资料</Badge>
                          </div>
                          <div className="col-start-2 row-start-2 flex shrink-0 items-center justify-self-end gap-1.5 sm:contents">
                            {doc.filename ? (
                              <>
                                <a
                                  href={`/api/suppliers/${supplier.id}/docs/${doc.id}/file`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="border-border text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring inline-flex size-7 shrink-0 items-center justify-center border transition-colors focus-visible:ring-2 focus-visible:outline-none"
                                  aria-label={`查看 ${doc.name} 原件`}
                                  title="查看原件"
                                >
                                  <FileText className="size-3.5" aria-hidden="true" />
                                </a>
                                <a
                                  href={`/api/suppliers/${supplier.id}/docs/${doc.id}/file?download=1`}
                                  className="border-border text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring inline-flex size-7 shrink-0 items-center justify-center border transition-colors focus-visible:ring-2 focus-visible:outline-none"
                                  aria-label={`下载 ${doc.name}`}
                                  title="下载原件"
                                >
                                  <Download className="size-3.5" aria-hidden="true" />
                                </a>
                              </>
                            ) : null}
                            {canEditSupplier ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground hover:text-destructive border-border size-7 border"
                                aria-label={`删除 ${doc.name}`}
                                onClick={() =>
                                  setPendingDelete({ id: doc.id, label: doc.name })
                                }
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </Button>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </FramePanel>
                </Frame>
              ) : null}
            </TabsContent>

            <TabsContent value="visits">
              <Frame dense spacing="sm" className="min-w-0">
                <FrameHeader>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <IconTile size="sm" aria-hidden="true">
                      <ClipboardCheck />
                    </IconTile>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <FrameTitle>考察记录</FrameTitle>
                      <FrameDescription className="text-xs">
                        {visits.length === 0
                          ? "暂无考察报告"
                          : `共 ${visits.length} 份 · 最近考察 ${dayOf(latestVisit)}`}
                      </FrameDescription>
                    </div>
                  </div>
                </FrameHeader>
                <FramePanel>
                  {visits.length === 0 ? (
                    <Empty className="py-8">
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <MapPin />
                        </EmptyMedia>
                        <EmptyTitle>还没有考察记录</EmptyTitle>
                        <EmptyDescription>
                          该供应商在 supplier_visit 里没有记录。
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : (
                    <Timeline value={0}>
                      {visits.map((visit, index) => (
                        <TimelineItem key={visit.id} step={index + 1}>
                          <TimelineHeader>
                            <TimelineSeparator className="bg-border! translate-y-3!" />
                            <TimelineIndicator className="top-1.5! size-2! border-0! bg-muted-foreground/40" />
                            <TimelineTitle className="min-w-0 font-normal">
                              <Link
                                href={`/ledger/suppliers/visits/${visit.id}`}
                                className="block min-w-0 text-sm break-words hover:underline"
                              >
                                {visit.title || "考察报告"}
                              </Link>
                            </TimelineTitle>
                          </TimelineHeader>
                          <TimelineContent>
                            <TimelineDate className="mb-0 tabular-nums">
                              {dayOf(visit.visitDate)}
                            </TimelineDate>
                          </TimelineContent>
                        </TimelineItem>
                      ))}
                    </Timeline>
                  )}
                </FramePanel>
              </Frame>
            </TabsContent>

            <TabsContent value="record">
              <Frame dense spacing="sm" className="min-w-0">
                <FrameHeader>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <IconTile size="sm" aria-hidden="true">
                      <FileClock />
                    </IconTile>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <FrameTitle>建档信息</FrameTitle>
                      <FrameDescription className="text-xs">
                        建档时间与记录状态
                      </FrameDescription>
                    </div>
                  </div>
                </FrameHeader>
                <FramePanel>
                  <dl className={FACT_GRID}>
                    {[
                      {
                        label: "建档时间",
                        value: (
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="tabular-nums">
                              {supplier.createdAt ? dayOf(supplier.createdAt) : "未记录"}
                            </span>
                            <Badge variant="outline">历史基线</Badge>
                          </span>
                        ),
                      },
                      {
                        label: "记录状态",
                        value: <Badge variant="outline">已建档</Badge>,
                      },
                    ].map((fact) => (
                      <div key={fact.label} className="contents">
                        <dt className="text-muted-foreground">{fact.label}</dt>
                        <dd className="flex min-w-0 items-center leading-5">
                          {fact.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-muted-foreground mt-3 text-xs leading-5">
                    历史档案没有真实建档日期，统一以 2026-12-07 为基线回填；攒满 6 个月后换成真实建档趋势。
                  </p>
                </FramePanel>
              </Frame>
            </TabsContent>
          </div>
        </div>
      </Tabs>
      {canEditSupplier ? (
        <SupplierDocUploadDialog
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          supplierId={supplier.id}
          supplierName={supplier.name}
          onUploaded={() => {
            void onRefresh?.()
            router.refresh()
          }}
        />
      ) : null}
    </>
  )
}