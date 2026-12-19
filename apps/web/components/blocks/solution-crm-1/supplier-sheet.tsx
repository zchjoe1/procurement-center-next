"use client"

import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Separator } from "@/components/ui/separator"
import { IconPlaceholder } from "@/components/blocks/solution-inventory-2/icon-placeholder"

import type { SupplierRecord } from "@/lib/supplier-data"

/**
 * 供应商详情面板：照 solution-dev-ops-2 审计日志的 EventSheet 交互——
 * 点表格行 → 右侧内嵌 Sheet，头部标识 + 分区 dl 键值。
 * 版式与配色沿用模板 token，不动 CRM-1 表格本身。
 */
function Section({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 px-5 py-4">
      <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        {label}
      </h3>
      {children}
    </div>
  )
}

function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="contents">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="text-foreground min-w-0 text-sm">{value}</dd>
    </div>
  )
}

export function SupplierSheet({
  supplier,
  open,
  onOpenChange,
}: {
  supplier: SupplierRecord | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        initialFocus={false}
        className="left-auto flex flex-col gap-0 overflow-hidden rounded-xl p-0 outline-none data-[side=right]:inset-y-4 data-[side=right]:right-4 data-[side=right]:h-[calc(100svh-2rem)] data-[side=right]:w-[min(36rem,calc(100vw-2rem))] data-[side=right]:sm:max-w-none"
      >
        {supplier ? (
          <>
            <SheetHeader className="shrink-0 gap-0 border-b p-0">
              <div className="flex min-h-11 items-center justify-between gap-2 px-5">
                <span className="text-muted-foreground inline-flex items-center gap-2 font-mono text-xs">
                  <IconPlaceholder
                    lucide="Building2Icon"
                    tabler="IconBuilding"
                    hugeicons="Building04Icon"
                    phosphor="BuildingsIcon"
                    remixicon="RiBuilding2Line"
                    className="size-3.5"
                    aria-hidden="true"
                  />
                  {supplier.id}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="关闭供应商详情"
                  onClick={() => onOpenChange(false)}
                  className="shrink-0"
                >
                  <IconPlaceholder
                    lucide="XIcon"
                    tabler="IconX"
                    hugeicons="Cancel01Icon"
                    phosphor="XIcon"
                    remixicon="RiCloseLine"
                    aria-hidden="true"
                  />
                </Button>
              </div>
              <div className="flex min-w-0 flex-col gap-2 px-5 pt-1 pb-4">
                <div className="flex min-w-0 items-center gap-2">
                  <SheetTitle className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight">
                    {supplier.name}
                  </SheetTitle>
                  <Badge variant="outline">{supplier.grade}</Badge>
                  <Badge variant="outline">{supplier.designated}</Badge>
                </div>
                <SheetDescription className="text-muted-foreground text-xs">
                  {supplier.materials}
                </SheetDescription>
              </div>
            </SheetHeader>

            <div className="min-h-0 flex-1 overflow-y-auto">
              <Section label="档案信息">
                <dl className="grid grid-cols-[7.5rem_1fr] gap-x-4 gap-y-2.5">
                  <FactRow label="供应商编号" value={supplier.id} />
                  <FactRow label="分级" value={supplier.grade} />
                  <FactRow label="定点状态" value={supplier.designated} />
                  <FactRow label="联系人" value={supplier.contact} />
                  <FactRow label="联系电话" value={supplier.phone} />
                  <FactRow label="供货物资" value={supplier.materials} />
                  <FactRow label="地址" value={supplier.address} />
                </dl>
              </Section>

              <Separator className="opacity-60" />

              <Section label="资料概览">
                <dl className="grid grid-cols-[7.5rem_1fr] gap-x-4 gap-y-2.5">
                  <FactRow label="资质" value={`${supplier.certCount} 张`} />
                  <FactRow label="考察报告" value={`${supplier.visitCount} 份`} />
                  <FactRow
                    label="30 天内到期"
                    value={`${supplier.expiringSoon} 张`}
                  />
                </dl>
              </Section>
            </div>
          </>
        ) : (
          <SheetTitle className="sr-only">供应商详情</SheetTitle>
        )}
      </SheetContent>
    </Sheet>
  )
}
