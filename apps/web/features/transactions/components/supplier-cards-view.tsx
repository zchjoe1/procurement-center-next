"use client"

// 供应商页方向 B / 方案 C（指标主角卡）：卡片视图（桌面 3 列 / 手机单列）
// 与手机紧凑列表。数据来自 AuditEvent.supplier（真库 supplier 映射），
// 不改数据层与其它页面。视觉按 inv-design/Supplier-CRM/cards-list-plan/
// variants/README.md 的「方案 C」「共用约定」落地：只用现有 ReUI/Margin
// 组件与 token，数字用 text-xl 标准字阶，无任意字号/新增颜色。

import { Badge } from "@/components/reui/badge"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { GradeBadge } from "@/features/suppliers/grade-badge"
import { supplierInitialOf } from "@/features/suppliers/supplier-initial"
import { cn } from "cn"

import type { AuditEvent } from "./data"

function supplierFields(event: AuditEvent) {
  const supplier = event.supplier
  return {
    name: supplier?.name ?? event.resource.name,
    grade: supplier?.grade ?? "",
    designated: supplier?.designated ?? "—",
    materials: supplier?.materials ?? "—",
    certCount: supplier?.certCount ?? 0,
    visitCount: supplier?.visitCount ?? 0,
    contact: supplier?.contact ?? "—",
    address: supplier?.address ?? "—",
  }
}

/** C 方案卡片：名称独占整行，物资与徽章同一行 → 浅灰数字面板 → 联系人/时间/地址。 */
export function SupplierCard({
  event,
  onOpen,
}: {
  event: AuditEvent
  onOpen: (id: string) => void
}) {
  const supplier = supplierFields(event)
  const address = supplier.address && supplier.address !== "—" ? supplier.address : "—"

  return (
    <Card
      role="button"
      tabIndex={0}
      aria-label={`${supplier.name}，查看详情`}
      onClick={() => onOpen(event.id)}
      onKeyDown={(keyEvent) => {
        if (keyEvent.target !== keyEvent.currentTarget) return
        if (keyEvent.key === "Enter" || keyEvent.key === " ") {
          keyEvent.preventDefault()
          onOpen(event.id)
        }
      }}
      className="group/supplier-card min-w-0 cursor-pointer gap-2.5 rounded-xl bg-card p-3 py-3 text-xs ring-1 ring-foreground/10 transition-colors hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <span
          aria-hidden="true"
          className="flex size-7 flex-none items-center justify-center rounded-md border border-border bg-muted text-xs leading-none font-semibold text-muted-foreground"
        >
          {supplierInitialOf(supplier.name)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3
            className="min-w-0 truncate text-sm leading-5 font-semibold text-foreground"
            title={supplier.name}
          >
            {supplier.name}
          </h3>
          <div className="flex min-w-0 items-center gap-1.5">
            <div
              className="min-w-0 flex-1 truncate text-xs leading-4 text-muted-foreground"
              title={supplier.materials}
            >
              供货物资：{supplier.materials || "—"}
            </div>
            <span className="flex flex-none items-center gap-1">
              <GradeBadge grade={supplier.grade} />
              <Badge
                variant={
                  event.outcome === "success"
                    ? "success-light"
                    : "warning-light"
                }
              >
                {supplier.designated || "—"}
              </Badge>
            </span>
          </div>
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-2 gap-2 rounded-lg bg-muted/40 px-3 py-2.5">
        <div className="flex min-w-0 flex-col">
          <span className="text-xl leading-[26px] font-semibold tracking-tight text-foreground tabular-nums whitespace-nowrap">
            {supplier.certCount}
            <small className="ml-0.5 text-xs leading-4 font-medium tracking-normal text-muted-foreground">
              张
            </small>
          </span>
          <span className="text-xs leading-4 text-muted-foreground">资质</span>
        </div>
        <div className="flex min-w-0 flex-col border-l border-border pl-3.5">
          <span className="text-xl leading-[26px] font-semibold tracking-tight text-foreground tabular-nums whitespace-nowrap">
            {supplier.visitCount}
            <small className="ml-0.5 text-xs leading-4 font-medium tracking-normal text-muted-foreground">
              份
            </small>
          </span>
          <span className="text-xs leading-4 text-muted-foreground">考察</span>
        </div>
      </div>

      <div className="flex min-w-0 items-center gap-2 text-xs leading-4">
        <span className="shrink-0 whitespace-nowrap">
          <span className="text-muted-foreground">联系人</span>{" "}
          <b className="font-medium text-foreground">{supplier.contact}</b>
        </span>
        <span aria-hidden="true" className="shrink-0 text-muted-foreground/50">
          ·
        </span>
        <span
          className="min-w-0 truncate text-muted-foreground"
          title={address}
        >
          {address}
        </span>
      </div>
    </Card>
  )
}

export function SupplierCards({
  events,
  onOpen,
}: {
  events: AuditEvent[]
  onOpen: (id: string) => void
}) {
  return (
    <div className="grid grid-cols-1 gap-2.5 py-2.5 lg:grid-cols-3 lg:gap-3 lg:p-3">
      {events.map((event) => (
        <SupplierCard key={event.id} event={event} onOpen={onOpen} />
      ))}
    </div>
  )
}

/** 手机切列表时的紧凑行：名称 + 供货物资 + 分级/定点徽章，无表头、不横滑。 */
export function SupplierCompactList({
  events,
  onOpen,
}: {
  events: AuditEvent[]
  onOpen: (id: string) => void
}) {
  return (
    <div className="flex flex-col">
      {events.map((event) => {
        const supplier = supplierFields(event)
        return (
          <Button
            key={event.id}
            variant="ghost"
            type="button"
            onClick={() => onOpen(event.id)}
            className={cn(
              "flex h-auto w-full shrink items-center justify-between gap-2.5 rounded-none border-x-0 border-t-0 border-b border-border bg-transparent px-3 py-2.5 text-left font-normal whitespace-normal transition-colors last:border-b-0 hover:bg-muted/30 focus-visible:bg-muted/30 focus-visible:ring-0 focus-visible:outline-none active:not-aria-[haspopup]:translate-y-0"
            )}
          >
            <span className="min-w-0 flex-1">
              <span
                className="block truncate text-sm font-semibold text-foreground"
                title={supplier.name}
              >
                {supplier.name}
              </span>
              <span
                className="mt-0.5 block truncate text-xs text-muted-foreground"
                title={supplier.materials}
              >
                {supplier.materials || "—"}
              </span>
            </span>
            <span className="flex flex-none items-center gap-1">
              <GradeBadge grade={supplier.grade} />
              <Badge
                variant={
                  event.outcome === "success"
                    ? "success-light"
                    : "warning-light"
                }
              >
                {supplier.designated || "—"}
              </Badge>
            </span>
          </Button>
        )
      })}
    </div>
  )
}
