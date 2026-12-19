"use client"

import { type ReactNode } from "react"
import Link from "next/link"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { IconPlaceholder } from "./icon-placeholder"

import {
  buildFacts,
  statusLabel,
  statusVariant,
  type LedgerRow,
  type StandardFact,
} from "./data"

// Section wrapper: the px-5 rhythm and Separator between blocks from sheet-11.
function Section({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 px-5 py-4">
      {label ? (
        <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          {label}
        </h3>
      ) : null}
      {children}
    </div>
  )
}

// FactRow: definition facts as a label/value dl, the grammar from sheet-11.
function FactRow({ fact }: { fact: StandardFact }) {
  return (
    <div className="contents">
      <dt className="text-muted-foreground text-sm">{fact.label}</dt>
      <dd
        className={cn(
          "text-foreground min-w-0 text-sm",
          fact.mono && "font-mono text-xs"
        )}
      >
        {fact.value}
      </dd>
    </div>
  )
}

export function StockDetailSheet({
  open,
  onOpenChange,
  row,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  row: LedgerRow | null
}) {
  if (!row) return null
  const facts = buildFacts(row)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        initialFocus={false}
        className="bg-popover inset-y-4 right-4 left-auto z-[60] flex h-[calc(100svh-2rem)] w-[min(30rem,calc(100vw-2rem))] max-w-none flex-col gap-0 overflow-hidden rounded-xl p-0 outline-none"
      >
        {/* Header */}
        <SheetHeader className="shrink-0 gap-0 border-b p-0">
          <div className="flex min-h-11 items-center justify-between gap-2 px-5">
            <span className="text-muted-foreground inline-flex items-center gap-2 font-mono text-xs">
              <IconPlaceholder
                lucide="FileTextIcon"
                tabler="IconFileText"
                hugeicons="File02Icon"
                phosphor="FileTextIcon"
                remixicon="RiFileTextLine"
                className="size-3.5"
                aria-hidden="true"
              />
              {row.sku}
            </span>
            <SheetClose
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="关闭标准详情"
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
              }
            />
          </div>
          <div className="flex min-w-0 flex-col gap-2 px-5 pt-1 pb-4">
            <div className="flex min-w-0 items-center gap-2">
              <SheetTitle className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight">
                {row.name}
              </SheetTitle>
              <Badge variant={statusVariant[row.status]}>
                {statusLabel[row.status]}
              </Badge>
            </div>
            <SheetDescription className="text-muted-foreground text-xs">
              {row.category} · {row.subcategory}
            </SheetDescription>
          </div>
        </SheetHeader>

        {/* Body */}
        <div className="min-h-0 flex-1">
          <ScrollArea className="h-full min-h-0">
            {/* Hero: chemical-table availability */}
            <Section>
              <div className="flex items-end justify-between gap-3">
                <span className="text-foreground text-4xl font-semibold tracking-tight tabular-nums">
                  {row.hasChem ? "可比对" : "仅原件"}
                </span>
                <span className="text-muted-foreground pb-1 text-xs">
                  {row.hasChem ? "含化学成分表" : "无化学成分表"}
                </span>
              </div>
              <div className="text-muted-foreground flex items-center justify-between gap-2 text-xs tabular-nums">
                <span>{row.category}</span>
                <span>{row.subcategory}</span>
                <span>{row.docId ? "有原件" : "无原件"}</span>
              </div>
            </Section>

            <Separator className="opacity-60" />

            {/* Standard facts */}
            <Section label="标准信息">
              <dl className="grid grid-cols-[7.5rem_1fr] gap-x-4 gap-y-2.5">
                {facts.map((fact) => (
                  <FactRow key={fact.label} fact={fact} />
                ))}
              </dl>
            </Section>

            <Separator className="opacity-60" />

            {/* Full detail entry */}
            <Section label="完整信息">
              <Button
                type="button"
                variant="outline"
                nativeButton={false}
                render={
                  <Link href={`/ledger/standards/${row.id}`} target="_blank" />
                }
              >
                <IconPlaceholder
                  lucide="ExternalLinkIcon"
                  tabler="IconExternalLink"
                  hugeicons="ExternalLink01Icon"
                  phosphor="ArrowSquareOutIcon"
                  remixicon="RiExternalLinkLine"
                  data-icon="inline-start"
                  aria-hidden="true"
                />
                查看完整标准详情与原件
              </Button>
            </Section>
          </ScrollArea>
        </div>
      </SheetContent>
    </Sheet>
  )
}
