"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { toast } from "sonner"

import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import { Plus } from "lucide-react"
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
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { FileText, MapPin, Trash2 } from "lucide-react"

import type { AuditEvent } from "./data-types"
import { FactGroup } from "./event-tabs"
import { GradeBadge } from "./supplier-columns"
import { SupplierEditForm } from "./supplier-edit-form"
import { SupplierDocUploadDialog } from "./supplier-doc-upload-dialog"
import type { SupplierSaved } from "./data-types"

/**
 * 供应商抽屉正文：把 Audit Log block 的审计语义字段（操作者、网络与会话标识、
 * 成本中心、投递状态、审核动作）换成供应商自己的字段。
 *
 * 数据全部来自真库：supplier（基本信息与建档）、supplier_doc（资质，只含未被替代
 * 的 cert，与资质页同口径）、supplier_visit（考察）。空值写「未填写」，不写 None。
 * 只读系统没有审核流程，所以不提供「标记已审核」「记录历史」这类动作。
 */

const TABS = [
  { value: "profile", label: "基本信息" },
  { value: "certs", label: "资质" },
  { value: "visits", label: "考察" },
  { value: "record", label: "建档" },
] as const

function DesignationBadge({ designated }: { designated: string }) {
  return designated === "已定点" ? (
    <Badge variant="success-outline">已定点</Badge>
  ) : (
    <Badge variant="outline">非定点</Badge>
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

export function SupplierSheetBody({
  event,
  editing = false,
  canEditSupplier = false,
  onSaved,
  onCancel,
}: {
  event: AuditEvent
  /** 编辑态：第一批 5 个字段的表单替换整个页签区。 */
  editing?: boolean
  /** 是否显示资质上传入口（写操作试点，仅 admin）。 */
  canEditSupplier?: boolean
  onSaved?: (updated: SupplierSaved) => void
  onCancel?: () => void
}) {
  const supplier = event.supplier
  const router = useRouter()
  const [tab, setTab] = useState<string>("profile")
  const [uploadOpen, setUploadOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<{
    id: number
    label: string
  } | null>(null)
  const [deleting, setDeleting] = useState(false)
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
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败")
    } finally {
      setDeleting(false)
    }
  }

  const certs = supplier.certs ?? []
  const visits = supplier.visits ?? []
  const expiredCount = certs.filter((cert) => cert.expired).length
  const dueSoonCount = certs.filter((cert) => cert.expiring && !cert.expired).length
  const latestVisit = visits.reduce(
    (latest, visit) => (visit.visitDate > latest ? visit.visitDate : latest),
    ""
  )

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
      <TabsList
        variant="line"
        className="h-auto w-full shrink-0 justify-start gap-5 border-b px-5 py-0 group-data-horizontal/tabs:h-auto"
      >
        {TABS.map((item) => (
          <TabsTrigger
            key={item.value}
            value={item.value}
            className="h-auto flex-none px-0 pb-2.5 text-xs font-medium data-active:text-foreground"
          >
            {item.label}
            {item.value === "certs" && certs.length > 0 ? (
              <Badge variant="outline" radius="full" className="tabular-nums">
                {certs.length}
              </Badge>
            ) : null}
            {item.value === "visits" && visits.length > 0 ? (
              <Badge variant="outline" radius="full" className="tabular-nums">
                {visits.length}
              </Badge>
            ) : null}
          </TabsTrigger>
        ))}
      </TabsList>

      <div className="no-scrollbar min-h-0 flex-1 scroll-fade-y scroll-py-10 overflow-y-auto">
        <div className="flex flex-col gap-4 px-5 py-5">
          <TabsContent value="profile">
            <FactGroup
              title="供应商档案"
              facts={[
                { label: "供应商名称", value: supplier.name },
                { label: "分级", value: <GradeBadge grade={supplier.grade} /> },
                {
                  label: "定点状态",
                  value: <DesignationBadge designated={supplier.designated} />,
                },
                { label: "供货物资", value: orEmpty(supplier.materials) },
                { label: "联系人", value: orEmpty(supplier.contact) },
                { label: "电话", value: orEmpty(supplier.phone) },
                { label: "地址", value: orEmpty(supplier.address) },
              ]}
            />
          </TabsContent>

          <TabsContent value="certs">
            {canEditSupplier ? (
              <div className="flex justify-end px-1 pb-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setUploadOpen(true)}>
                  <Plus className="size-3.5" />
                  上传证件
                </Button>
              </div>
            ) : null}
            {certs.length === 0 ? (
              <Empty className="py-10">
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
              <div className="flex flex-col gap-3">
                <p className="text-xs text-muted-foreground">
                  共 {certs.length} 张未被替代的证件，其中已过期 {expiredCount} 张、30 天内到期{" "}
                  {dueSoonCount} 张。
                </p>
                <ul className="flex flex-col divide-y">
                  {certs.map((cert) => (
                    <li
                      key={cert.id}
                      className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-2.5"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm">
                        {cert.name || cert.type || "资质"}
                      </span>
                      {cert.certNo ? (
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {cert.certNo}
                        </span>
                      ) : null}
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {cert.expiryDate ? `至 ${dayOf(cert.expiryDate)}` : "无到期日"}
                      </span>
                      {cert.expired ? (
                        <Badge variant="destructive-light">已过期</Badge>
                      ) : cert.expiring ? (
                        <Badge variant="warning-light">30 天内到期</Badge>
                      ) : (
                        <Badge variant="success-light">有效</Badge>
                      )}
                      {canEditSupplier ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-destructive size-7"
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
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <AlertDialog
              open={pendingDelete !== null}
              onOpenChange={(open) => {
                if (!open && !deleting) setPendingDelete(null)
              }}
            >
              <AlertDialogContent size="sm">
                <AlertDialogHeader>
                  <AlertDialogTitle>删除这张证件？</AlertDialogTitle>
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
          </TabsContent>

          <TabsContent value="visits">
            {visits.length === 0 ? (
              <Empty className="py-10">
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
              <div className="flex flex-col gap-4">
                <FactGroup
                  title="考察记录"
                  facts={[
                    { label: "考察报告", value: `${visits.length} 份` },
                    {
                      label: "最近考察",
                      value: (
                        <span className="tabular-nums">{dayOf(latestVisit)}</span>
                      ),
                    },
                  ]}
                />
                <ul className="flex flex-col divide-y">
                  {visits.map((visit) => (
                    <li key={visit.id} className="py-2.5">
                      <Link
                        href={`/ledger/suppliers/visits/${visit.id}`}
                        className="flex min-w-0 items-center gap-3 text-sm hover:underline"
                      >
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                          {dayOf(visit.visitDate)}
                        </span>
                        <span className="min-w-0 truncate">{visit.title || "考察报告"}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </TabsContent>

          <TabsContent value="record">
            <FactGroup
              title="建档信息"
              facts={[
                { label: "供应商编号", value: `SUP-${supplier.id}` },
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
                { label: "记录状态", value: <Badge variant="outline">已建档</Badge> },
              ]}
            />
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              历史档案没有真实建档日期，统一以 2026-12-07 为基线回填；攒满 6 个月后换成真实建档趋势。
            </p>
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
        onUploaded={() => router.refresh()}
      />
    ) : null}
    </>
  )
}
