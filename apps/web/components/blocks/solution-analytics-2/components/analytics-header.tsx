import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import {
  isSegmentFilter,
  SEGMENT_LABELS,
  SEGMENT_OPTIONS,
  USER,
  type SegmentFilter,
} from "./data"
import { ChevronsUpDownIcon, CheckIcon, RefreshCwIcon, FileDownIcon } from "lucide-react"

const WORKSPACES = [
  {
    name: "Aster Cloud",
    label: "Product Led B2B",
    active: true,
  },
  {
    name: "Northstar CRM",
    label: "Expansion analytics",
    active: false,
  },
  {
    name: "Vertex Labs",
    label: "Lifecycle experiments",
    active: false,
  },
  {
    name: "Orbit Support",
    label: "Customer success",
    active: false,
  },
]

const SEGMENT_DOT_CLASS: Record<SegmentFilter, string> = {
  all: "bg-slate-400",
  "trial-workspaces": "bg-sky-500",
  "expansion-accounts": "bg-violet-500",
  "invite-teams": "bg-emerald-500",
  "dormant-admins": "bg-amber-500",
}

function AsterLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id="solution-analytics-2-aster"
          x1="0"
          y1="0"
          x2="28"
          y2="28"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0ea5e9" />
          <stop offset="50%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#14b8a6" />
        </linearGradient>
      </defs>
      <circle cx="14" cy="14" r="14" fill="url(#solution-analytics-2-aster)" />
    </svg>
  )
}

function OrgSwitcher() {
  const activeWorkspace =
    WORKSPACES.find((workspace) => workspace.active) ?? WORKSPACES[0]!

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" />}>
        <AsterLogo className="size-5" />
        <span className="hidden md:block">{activeWorkspace.name}</span>
        <ChevronsUpDownIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent sideOffset={7} align="start" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Workspace</DropdownMenuLabel>
          {WORKSPACES.map((workspace) => (
            <DropdownMenuItem key={workspace.name}>
              <AsterLogo className="size-5" />
              <div className="flex min-w-0 flex-col">
                <span className="text-foreground text-sm">
                  {workspace.name}
                </span>
                <span className="text-muted-foreground text-xs">
                  {workspace.label}
                </span>
              </div>
              {workspace.active ? (
                <CheckIcon className="ml-auto" aria-hidden="true" />
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function SegmentSwitcher({
  segmentFilter,
  onSegmentFilterChange,
}: {
  segmentFilter: SegmentFilter
  onSegmentFilterChange: (segment: SegmentFilter) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" />}>
        <span
          className={`${SEGMENT_DOT_CLASS[segmentFilter]} size-2 shrink-0 rounded-full`}
        />
        <span className="hidden md:block">{SEGMENT_LABELS[segmentFilter]}</span>
        <ChevronsUpDownIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent sideOffset={7} className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Segments</DropdownMenuLabel>
          {SEGMENT_OPTIONS.map((option) => (
            <DropdownMenuItem
              key={option.value}
              onClick={() => {
                if (isSegmentFilter(option.value)) {
                  onSegmentFilterChange(option.value)
                }
              }}
            >
              <span
                className={`${SEGMENT_DOT_CLASS[option.value]} size-2 shrink-0 rounded-full`}
              />
              <span>{option.label}</span>
              {segmentFilter === option.value ? (
                <CheckIcon className="ml-auto" aria-hidden="true" />
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function HeaderActions({
  exporting,
  refreshing,
  onRefresh,
  onExportReport,
}: {
  exporting: boolean
  refreshing: boolean
  onRefresh: () => void
  onExportReport: () => void
}) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onRefresh}
        disabled={refreshing}
        aria-label="Refresh report"
      >
        <RefreshCwIcon className={refreshing ? "animate-spin" : undefined} aria-hidden="true" />
      </Button>

      <Button type="button" onClick={onExportReport} disabled={exporting}>
        <FileDownIcon className={exporting ? "animate-pulse" : undefined} aria-hidden="true" />
        <span className="hidden md:block">
          {exporting ? "Exporting" : "Export CSV"}
        </span>
      </Button>

      <Separator orientation="vertical" className="my-auto h-4" />

      <Avatar
        className="size-6 rounded-md"
        aria-label={`${USER.name}, ${USER.role}`}
      >
        {USER.avatar ? <AvatarImage src={USER.avatar} alt={USER.name} /> : null}
        <AvatarFallback className="bg-primary text-primary-foreground text-[10px] font-semibold">
          {USER.initials}
        </AvatarFallback>
      </Avatar>
    </div>
  )
}

export function AnalyticsHeader({
  segmentFilter,
  onSegmentFilterChange,
  exporting,
  refreshing,
  onRefresh,
  onExportReport,
}: {
  segmentFilter: SegmentFilter
  onSegmentFilterChange: (segment: SegmentFilter) => void
  exporting: boolean
  refreshing: boolean
  onRefresh: () => void
  onExportReport: () => void
}) {
  return (
    <header className="flex min-h-12 w-full shrink-0 items-center justify-between gap-2">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <OrgSwitcher />
          </BreadcrumbItem>
          <BreadcrumbSeparator className="hidden sm:flex">
            /
          </BreadcrumbSeparator>
          <BreadcrumbItem>
            <SegmentSwitcher
              segmentFilter={segmentFilter}
              onSegmentFilterChange={onSegmentFilterChange}
            />
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <HeaderActions
        exporting={exporting}
        refreshing={refreshing}
        onRefresh={onRefresh}
        onExportReport={onExportReport}
      />
    </header>
  )
}