"use client"

// This file keeps "use no memo": its own cell/header templates read state
// through builder calls on a stable row/column, which React Compiler cannot
// see. The primitive wraps its own such reads in TanStack's Subscribe; a
// consumer template has to opt out or subscribe itself.
"use no memo"

import { memo, type ComponentProps } from "react"
import { Badge } from "@/components/reui/badge"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { type ColumnDef } from "@tanstack/react-table"
import { cn } from "cn"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Item } from "@/components/ui/item"
import {
  FEATURE_UNITS,
  formatEventCount,
  latestActive,
  sumEvents,
  weightedMomentum,
  type AdoptionCohort,
  type AdoptionRow,
  type AdoptionStatus,
  type AreaGroupRow,
  type FeatureRow,
  type FeatureUnit,
} from "./adoption-grid-data"
import { type ReportPerson } from "./data"
import { TrendingUp, TrendingDown, ArrowRightIcon, CalendarDaysIcon, MoreHorizontalIcon, EyeIcon, CopyIcon, ExternalLinkIcon, ChevronRightIcon } from "lucide-react"

export type FeatureAction = "open" | "copy" | "explore"

const cohortVariant: Record<
  AdoptionCohort,
  ComponentProps<typeof Badge>["variant"]
> = {
  Trial: "outline",
  Growth: "outline",
  Scale: "outline",
}

const statusVariant: Record<
  AdoptionStatus,
  ComponentProps<typeof Badge>["variant"]
> = {
  Growing: "success-light",
  Steady: "warning-light",
  "At Risk": "destructive-light",
}

// Per-feature brand mark: a colored monogram tile stands in for a real product
// icon. Tint is stable per feature id; the monogram is the initials of the
// first two words of the feature name.
const BRAND_TINTS = [
  "border-blue-200 bg-blue-100 text-blue-700 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300",
  "border-violet-200 bg-violet-100 text-violet-700 dark:border-violet-900 dark:bg-violet-950 dark:text-violet-300",
  "border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300",
  "border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300",
  "border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-300",
  "border-cyan-200 bg-cyan-100 text-cyan-700 dark:border-cyan-900 dark:bg-cyan-950 dark:text-cyan-300",
]

// Cycle the tints by position within each area so an area's features get
// distinct colors (an area with more than six repeats from the first tint).
const BRAND_TINT_BY_ID = new Map<string, string>()
const areaTintCursor = new Map<FeatureUnit["areaId"], number>()
for (const feature of FEATURE_UNITS) {
  const cursor = areaTintCursor.get(feature.areaId) ?? 0
  BRAND_TINT_BY_ID.set(feature.id, BRAND_TINTS[cursor % BRAND_TINTS.length])
  areaTintCursor.set(feature.areaId, cursor + 1)
}

function brandTint(id: string) {
  return BRAND_TINT_BY_ID.get(id) ?? BRAND_TINTS[0]
}

function featureMonogram(name: string) {
  const words = name.trim().split(/\s+/)
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
}

function isFeatureRow(row: AdoptionRow): row is FeatureRow {
  return row.kind === "feature"
}

function getAreaFeatures(row: AreaGroupRow): FeatureUnit[] {
  return row.subRows?.map((item) => item.feature) ?? []
}

/** Color tone keyed on week-over-week momentum (100% = flat). */
function momentumTone(value: number) {
  if (value >= 100) return "text-emerald-600 dark:text-emerald-500"
  return "text-rose-600 dark:text-rose-500"
}

// ── Shared cells ──

const OwnerAvatar = memo(function OwnerAvatar({
  owner,
  className,
}: {
  owner: ReportPerson
  className?: string
}) {
  return (
    <Avatar className={cn("size-6 shrink-0", className)}>
      {owner.avatar ? (
        <AvatarImage src={owner.avatar} alt={owner.name} />
      ) : null}
      <AvatarFallback className="text-[10px]">{owner.initials}</AvatarFallback>
    </Avatar>
  )
})

export function MomentumValue({ value }: { value: number }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-sm tabular-nums",
        momentumTone(value)
      )}
    >
      {value >= 100 ? (
        <TrendingUp className="size-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <TrendingDown className="size-3.5 shrink-0" aria-hidden="true" />
      )}
      {value}%
    </span>
  )
}

// ── Feature (leaf) cells ──

function FeatureLogoTile({ feature }: { feature: FeatureUnit }) {
  return (
    <Item
      render={<span />}
      aria-hidden="true"
      className={cn(
        "flex size-7 shrink-0 items-center justify-center border p-0 text-xs font-semibold tracking-tight",
        brandTint(feature.id)
      )}
    >
      {featureMonogram(feature.name)}
    </Item>
  )
}

function FeatureNameAffordance({ name }: { name: string }) {
  return (
    <span className="group/feature-name inline-flex min-w-0 items-center gap-1 truncate">
      <span
        data-slot="adoption-feature-name"
        className="hover:text-primary text-foreground max-w-full cursor-pointer truncate py-0.25 transition-colors"
      >
        {name}
      </span>
      <ArrowRightIcon className="size-3 shrink-0 -translate-x-1 opacity-0 transition group-hover/feature-name:translate-x-0 group-hover/feature-name:opacity-100" aria-hidden="true" />
    </span>
  )
}

function FeatureNameCell({ feature }: { feature: FeatureUnit }) {
  return (
    <div
      data-adoption-row="feature"
      className="flex min-w-0 items-center gap-3 ps-8"
    >
      <FeatureLogoTile feature={feature} />
      <div className="min-w-0 flex-1 text-sm leading-5 font-medium">
        <FeatureNameAffordance name={feature.name} />
      </div>
    </div>
  )
}

function OwnerCell({ owner }: { owner: ReportPerson }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <OwnerAvatar owner={owner} />
      <span className="text-foreground min-w-0 truncate text-sm">
        {owner.name}
      </span>
    </div>
  )
}

function ActiveCell({ feature }: { feature: FeatureUnit }) {
  return (
    <Badge variant="outline" className="bg-background gap-1.5">
      <CalendarDaysIcon className="text-muted-foreground size-3.5" aria-hidden="true" />
      <span className="tabular-nums">{feature.activeLabel}</span>
    </Badge>
  )
}

function FeatureActionsCell({
  feature,
  onAction,
}: {
  feature: FeatureUnit
  onAction: (action: FeatureAction, feature: FeatureUnit) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={`Actions for ${feature.name}`}
          />
        }
      >
        <MoreHorizontalIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      {/* Content */}
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => onAction("open", feature)}>
            <EyeIcon aria-hidden="true" />
            View feature
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAction("copy", feature)}>
            <CopyIcon aria-hidden="true" />
            Copy ID
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => onAction("explore", feature)}>
            <ExternalLinkIcon aria-hidden="true" />
            Open in explorer
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// ── Area (group) cells ──

function AreaExpandButton({
  label,
  expanded,
  onToggle,
}: {
  label: string
  expanded: boolean
  onToggle: () => void
}) {
  return (
    <Button
      type="button"
      size="icon-sm"
      variant="ghost"
      aria-label={expanded ? `Collapse ${label}` : `Expand ${label}`}
      aria-expanded={expanded}
      className="text-muted-foreground hover:text-foreground size-6 shrink-0 p-0 shadow-none"
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onToggle()
      }}
    >
      <ChevronRightIcon className={cn(
                    "size-3.5 shrink-0 transition-transform duration-150",
                    expanded && "rotate-90"
                  )} aria-hidden="true" />
    </Button>
  )
}

function AreaGroupCell({
  row,
  expanded,
  onToggle,
}: {
  row: AreaGroupRow
  expanded: boolean
  onToggle: () => void
}) {
  const count = row.subRows?.length ?? 0

  return (
    <div data-adoption-row="area" className="flex min-w-0 items-center gap-2">
      <AreaExpandButton
        label={row.area.name}
        expanded={expanded}
        onToggle={onToggle}
      />
      {row.area.icon}
      <span className="text-foreground min-w-0 truncate text-sm font-semibold">
        {row.area.name}
      </span>
      <Badge variant="outline" className="shrink-0">
        {count}
      </Badge>
    </div>
  )
}

/** Right-aligned numeric slot shared by feature and group rows. */
function NumericSlot({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex w-full items-center justify-end", className)}>
      {children}
    </div>
  )
}

export function createAdoptionColumns({
  onAction,
}: {
  onAction: (action: FeatureAction, feature: FeatureUnit) => void
}): ColumnDef<DataGridFeatures, AdoptionRow>[] {
  return [
    {
      accessorFn: (row) =>
        isFeatureRow(row) ? row.feature.name : row.area.name,
      id: "feature",
      header: ({ column }) => (
        <DataGridColumnHeader title="Feature" column={column} />
      ),
      cell: ({ row }) =>
        isFeatureRow(row.original) ? (
          <FeatureNameCell feature={row.original.feature} />
        ) : (
          <AreaGroupCell
            row={row.original}
            expanded={row.getIsExpanded()}
            onToggle={row.getToggleExpandedHandler()}
          />
        ),
      enableHiding: false,
      enableSorting: false,
      minSize: 240,
      meta: {
        headerTitle: "Feature",
        autoSize: true,
      },
    },
    {
      accessorFn: (row) =>
        isFeatureRow(row) ? row.feature.owner.name : row.area.summary,
      id: "owner",
      header: ({ column }) => (
        <DataGridColumnHeader title="Owner" column={column} />
      ),
      cell: ({ row }) =>
        isFeatureRow(row.original) ? (
          <OwnerCell owner={row.original.feature.owner} />
        ) : (
          <span className="text-muted-foreground truncate text-sm">
            {row.original.area.summary}
          </span>
        ),
      size: 190,
      enableSorting: false,
      meta: {
        headerTitle: "Owner",
      },
    },
    {
      accessorFn: (row) => (isFeatureRow(row) ? row.feature.cohort : ""),
      id: "cohort",
      header: ({ column }) => (
        <DataGridColumnHeader title="Cohort" column={column} />
      ),
      cell: ({ row }) =>
        isFeatureRow(row.original) ? (
          <Badge variant={cohortVariant[row.original.feature.cohort]}>
            {row.original.feature.cohort}
          </Badge>
        ) : null,
      size: 120,
      enableSorting: false,
      meta: {
        headerTitle: "Cohort",
      },
    },
    {
      accessorFn: (row) => (isFeatureRow(row) ? row.feature.status : ""),
      id: "status",
      header: ({ column }) => (
        <DataGridColumnHeader title="Status" column={column} />
      ),
      cell: ({ row }) =>
        isFeatureRow(row.original) ? (
          <Badge variant={statusVariant[row.original.feature.status]}>
            {row.original.feature.status}
          </Badge>
        ) : null,
      size: 120,
      enableSorting: false,
      meta: {
        headerTitle: "Status",
      },
    },
    {
      accessorFn: (row) =>
        isFeatureRow(row)
          ? row.feature.events
          : sumEvents(getAreaFeatures(row)),
      id: "events",
      header: ({ column }) => (
        <DataGridColumnHeader
          title="Events"
          column={column}
          className="w-full justify-end text-right"
        />
      ),
      cell: ({ row }) => {
        const value = isFeatureRow(row.original)
          ? row.original.feature.events
          : sumEvents(getAreaFeatures(row.original))
        return (
          <NumericSlot>
            <span
              className={cn(
                "text-foreground text-sm tabular-nums",
                isFeatureRow(row.original) ? "font-medium" : "font-semibold"
              )}
            >
              {formatEventCount(value)}
            </span>
          </NumericSlot>
        )
      },
      size: 130,
      enableSorting: false,
      meta: {
        headerTitle: "Events",
        headerClassName: "text-right!",
        cellClassName: "text-right!",
      },
    },
    {
      accessorFn: (row) =>
        isFeatureRow(row)
          ? row.feature.momentum
          : weightedMomentum(getAreaFeatures(row)),
      id: "momentum",
      header: ({ column }) => (
        <DataGridColumnHeader
          title="Momentum"
          column={column}
          className="w-full justify-end text-right"
        />
      ),
      cell: ({ row }) => {
        const value = isFeatureRow(row.original)
          ? row.original.feature.momentum
          : weightedMomentum(getAreaFeatures(row.original))
        return (
          <NumericSlot>
            <MomentumValue value={value} />
          </NumericSlot>
        )
      },
      size: 130,
      enableSorting: false,
      meta: {
        headerTitle: "Momentum",
        headerClassName: "text-right!",
        cellClassName: "text-right!",
      },
    },
    {
      accessorFn: (row) =>
        isFeatureRow(row)
          ? row.feature.activeAt
          : (latestActive(getAreaFeatures(row))?.activeAt ?? ""),
      id: "active",
      header: ({ column }) => (
        <DataGridColumnHeader
          title="Last Active"
          column={column}
          className="w-full justify-end text-right"
        />
      ),
      cell: ({ row }) => {
        if (isFeatureRow(row.original)) {
          return (
            <div className="flex justify-end">
              <ActiveCell feature={row.original.feature} />
            </div>
          )
        }
        const recent = latestActive(getAreaFeatures(row.original))
        return (
          <div className="flex justify-end">
            {recent ? (
              <span className="inline-flex items-baseline gap-1.5 text-sm whitespace-nowrap">
                <span className="text-muted-foreground">Latest</span>
                <span className="text-foreground tabular-nums">
                  {recent.activeLabel}
                </span>
              </span>
            ) : (
              <span className="text-muted-foreground text-sm">--</span>
            )}
          </div>
        )
      },
      size: 168,
      minSize: 140,
      enableSorting: false,
      meta: {
        headerTitle: "Last Active",
        headerClassName: "text-right!",
      },
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) =>
        isFeatureRow(row.original) ? (
          <div className="flex justify-end">
            <FeatureActionsCell
              feature={row.original.feature}
              onAction={onAction}
            />
          </div>
        ) : null,
      size: 56,
      enableHiding: false,
      enableSorting: false,
    },
  ]
}