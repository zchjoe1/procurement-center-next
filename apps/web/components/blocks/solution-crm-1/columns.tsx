import { type ComponentProps } from "react"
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
import { IconPlaceholder } from "@/components/blocks/solution-inventory-2/icon-placeholder"

import { type DealRecord, type DealStatus } from "./data"

export type DealRowAction = "open" | "favorite" | "duplicate" | "archive"

const dealStatusVariant: Record<
  DealStatus,
  ComponentProps<typeof Badge>["variant"]
> = {
  "已定点": "success-outline",
  "候选": "warning-outline",
  "非定点": "info-outline",
}

const dealStatusDotClass: Record<DealStatus, string> = {
  "已定点": "bg-emerald-500 dark:bg-emerald-400",
  "候选": "bg-amber-500 dark:bg-amber-400",
  "非定点": "bg-sky-500 dark:bg-sky-400",
}

function DotSeparator() {
  return (
    <span
      className="bg-muted-foreground/45 size-1 shrink-0 rounded-full"
      aria-hidden="true"
    />
  )
}

function getProgressToneClass(value: number) {
  if (value >= 75) return "text-emerald-500 dark:text-emerald-400"
  if (value >= 40) return "text-amber-500 dark:text-amber-400"
  if (value > 0) return "text-sky-500 dark:text-sky-400"

  return "text-muted-foreground/35"
}

/** 真实供应商没有合作起止日，这一列改显联系方式（取数层的 phone/address）。 */
function getContactLine(deal: DealRecord) {
  return deal.dateRange || "—"
}

function getVisitLine(deal: DealRecord) {
  return deal.health === "Committed"
    ? "已定点供应商"
    : deal.health === "At Risk"
      ? "资质临期"
      : "非定点供应商"
}

function DealProgress({ deal }: { deal: DealRecord }) {
  const value = deal.progress
  const radius = 18
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference - (value / 100) * circumference
  const progressClassName = getProgressToneClass(value)

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <div className="relative size-10 shrink-0">
        <svg
          viewBox="0 0 44 44"
          className="absolute inset-0 size-10 -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="22"
            cy="22"
            r={radius}
            fill="none"
            className="stroke-muted-foreground/20"
            strokeWidth="3.25"
          />
          <circle
            cx="22"
            cy="22"
            r={radius}
            fill="none"
            className={cn("stroke-current", progressClassName)}
            strokeWidth="3.25"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <span className="text-muted-foreground absolute inset-0 flex items-center justify-center text-[9px] leading-none font-medium tabular-nums">
          {value}%
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-foreground text-sm font-medium tabular-nums">
          定点进度 {value}%
        </span>
        <span className="text-muted-foreground truncate text-xs tabular-nums">
          {deal.tasksCompleted} 张资质 · {deal.tasksTotal - deal.tasksCompleted} 份考察
        </span>
      </div>
    </div>
  )
}

function DealNameCell({ deal }: { deal: DealRecord }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-foreground truncate text-sm leading-5 font-medium">
        {deal.name}
      </span>
      <div className="text-muted-foreground flex min-w-0 flex-wrap items-center gap-1.5 text-xs">
        <span className="shrink-0">{deal.kind}</span>
        <DotSeparator />
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Avatar className="size-4 shrink-0">
            {deal.owner.avatar ? (
              <AvatarImage src={deal.owner.avatar} alt={deal.owner.name} />
            ) : null}
            <AvatarFallback className="text-[8px]">
              {deal.owner.initials}
            </AvatarFallback>
          </Avatar>
          <span className="truncate">{deal.owner.name}</span>
        </span>
        <DotSeparator />
        <span className="truncate">{deal.domain}</span>
      </div>
    </div>
  )
}

function DealDateCell({ deal }: { deal: DealRecord }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-foreground truncate text-sm font-medium tabular-nums">
        {getContactLine(deal)}
      </span>
      <span className="text-muted-foreground inline-flex min-w-0 items-center gap-1.5 truncate text-xs">
        <IconPlaceholder
          lucide="CalendarDaysIcon"
          tabler="IconCalendar"
          hugeicons="Calendar03Icon"
          phosphor="CalendarIcon"
          remixicon="RiCalendarLine"
          className="size-3.5 shrink-0"
          aria-hidden="true"
        />
        {getVisitLine(deal)}
      </span>
    </div>
  )
}

function DealStatusCell({ deal }: { deal: DealRecord }) {
  return (
    <Badge variant={dealStatusVariant[deal.status]}>
      <span
        className={cn(
          "size-1.5 shrink-0 rounded-full!",
          dealStatusDotClass[deal.status]
        )}
        aria-hidden="true"
      />
      {deal.status}
    </Badge>
  )
}

function DealActions({
  deal,
  onAction,
}: {
  deal: DealRecord
  onAction: (action: DealRowAction, deal: DealRecord) => void
}) {
  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label={`查看 ${deal.name}`}
        onClick={(event) => {
          event.stopPropagation()
          onAction("open", deal)
        }}
      >
        <IconPlaceholder
          lucide="FileTextIcon"
          tabler="IconFileText"
          hugeicons="File02Icon"
          phosphor="FileTextIcon"
          remixicon="RiFileTextLine"
          aria-hidden="true"
        />
      </Button>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label={`${deal.favorite ? "取消关注" : "关注"} ${deal.name}`}
        className={cn(deal.favorite && "text-amber-500")}
        onClick={(event) => {
          event.stopPropagation()
          onAction("favorite", deal)
        }}
      >
        <IconPlaceholder
          lucide="StarIcon"
          tabler="IconStar"
          hugeicons="StarIcon"
          phosphor="StarIcon"
          remixicon="RiStarLine"
          aria-hidden="true"
        />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`More actions for ${deal.name}`}
              onClick={(event) => event.stopPropagation()}
            />
          }
        >
          <IconPlaceholder
            lucide="MoreHorizontalIcon"
            tabler="IconDots"
            hugeicons="MoreHorizontalCircle01Icon"
            phosphor="DotsThreeIcon"
            remixicon="RiMoreLine"
            aria-hidden="true"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => onAction("duplicate", deal)}>
              <IconPlaceholder
                lucide="CopyIcon"
                tabler="IconCopy"
                hugeicons="Copy01Icon"
                phosphor="CopyIcon"
                remixicon="RiFileCopyLine"
                aria-hidden="true"
              />
              复制
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => onAction("archive", deal)}
            >
              <IconPlaceholder
                lucide="ArchiveIcon"
                tabler="IconArchive"
                hugeicons="Archive01Icon"
                phosphor="ArchiveIcon"
                remixicon="RiArchiveLine"
                aria-hidden="true"
              />
              归档
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

export function createDealGridColumns({
  onAction,
}: {
  onAction: (action: DealRowAction, deal: DealRecord) => void
}): ColumnDef<DataGridFeatures, DealRecord>[] {
  return [
    {
      accessorKey: "progress",
      id: "progress",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility={true} />
      ),
      cell: ({ row }) => <DealProgress deal={row.original} />,
      size: 210,
      enableSorting: true,
      enableHiding: false,
      enableResizing: false,
      meta: {
        headerTitle: "定点",
      },
    },
    {
      accessorKey: "name",
      id: "name",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility={true} />
      ),
      cell: ({ row }) => <DealNameCell deal={row.original} />,
      minSize: 300,
      enableSorting: true,
      enableHiding: false,
      enableResizing: false,
      meta: {
        autoSize: true,
        headerTitle: "供应商",
      },
    },
    {
      accessorKey: "dateStart",
      id: "dateStart",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility={true} />
      ),
      cell: ({ row }) => <DealDateCell deal={row.original} />,
      sortFn: (rowA, rowB) =>
        new Date(rowA.original.dateStart).getTime() -
        new Date(rowB.original.dateStart).getTime(),
      size: 180,
      enableSorting: true,
      enableHiding: false,
      enableResizing: false,
      meta: {
        headerTitle: "联系方式",
      },
    },
    {
      accessorKey: "status",
      id: "status",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility={true} />
      ),
      cell: ({ row }) => <DealStatusCell deal={row.original} />,
      size: 126,
      enableSorting: true,
      enableHiding: false,
      enableResizing: false,
      meta: {
        headerTitle: "分级",
      },
    },
    {
      id: "actions",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility={true} />
      ),
      cell: ({ row }) => (
        <DealActions deal={row.original} onAction={onAction} />
      ),
      size: 104,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      meta: {
        headerTitle: "操作",
      },
    },
  ]
}