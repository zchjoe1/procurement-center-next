import { useState, type RefObject } from "react"
import { Badge, type BadgeProps } from "@/components/reui/badge"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import { OWNER_IDS, OWNERS, type OwnerId } from "./data"
import { UI_ICONS } from "./icons"
import {
  GROUP_BY_OPTIONS,
  STATUS_FILTERS,
  type GroupBy,
  type StatusFilter,
} from "./invoice-groups"
import { ZOOMS, type Zoom } from "./timeline"
import {
  CAP_BOX,
  CAP_TRUNCATE,
  INFO_INK,
  PersonAvatar,
  PROMISE_BADGE,
  TONE_CLASS,
} from "./value-faces"

/** Each status in the light badge the grid gives it. */
const STATUS_BADGES: Record<
  StatusFilter,
  { variant: BadgeProps["variant"]; className?: string }
> = {
  all: { variant: "outline" },
  pastDue: { variant: "destructive-light" },
  dueSoon: { variant: "outline", className: TONE_CLASS.current.badgeClass },
  promised: { variant: "outline", className: PROMISE_BADGE },
  disputed: { variant: "info-light", className: INFO_INK },
  drafts: { variant: "outline" },
  closed: { variant: "success-light" },
}

const statusOfValue = (value: string | null | undefined) =>
  STATUS_FILTERS.find((item) => item.value === value)?.value ?? null

/** A status's mark in one 16px slot: its dot, or the filter glyph for All. */
function StatusMark({ item }: { item: (typeof STATUS_FILTERS)[number] }) {
  return (
    <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-4">
      {item.dot ? (
        <span
          aria-hidden="true"
          className={cn("size-2 rounded-full", item.dot)}
        />
      ) : (
        UI_ICONS.filter
      )}
    </span>
  )
}

/** A column the Columns menu can hide. */
interface ColumnChoice {
  id: string
  label: string
  visible: boolean
}

interface GridToolbarProps {
  status: StatusFilter
  counts: Record<StatusFilter, number>
  onStatusChange: (status: StatusFilter) => void
  searchRef: RefObject<HTMLInputElement | null>
  searchQuery: string
  onSearchChange: (value: string) => void
  /** The owners shown; none shows everyone's. */
  owners: OwnerId[]
  onOwnersChange: (owners: OwnerId[]) => void
  groupBy: GroupBy
  onGroupByChange: (groupBy: GroupBy) => void
  zoom: Zoom
  onZoomChange: (zoom: Zoom) => void
  columns: ColumnChoice[]
  onColumnChange: (id: string, visible: boolean) => void
}

// The controls after the search sit at the bar's right edge, placed by
// their own width. A slow device paints before the last of them has
// arrived, and the first then stepped left as the rest landed (296px at 8x
// CPU). The group shows once its last node, the marker that ends it, is in
// the document, as the app header's actions do.
const AWAIT_WHOLE = "[&:not(:has(>[data-group-end]))]:invisible"
/** The marker AWAIT_WHOLE waits for. Not rendered, so it takes no gap. */
const GROUP_END = <span data-group-end hidden />

export function GridToolbar({
  status,
  counts,
  onStatusChange,
  searchRef,
  searchQuery,
  onSearchChange,
  owners,
  onOwnersChange,
  groupBy,
  onGroupByChange,
  zoom,
  onZoomChange,
  columns,
  onColumnChange,
}: GridToolbarProps) {
  // On a phone the field folds into a square button until it is used.
  const [searchOpen, setSearchOpen] = useState(false)
  const showSearch = searchOpen || searchQuery.length > 0
  const shown =
    STATUS_FILTERS.find((item) => item.value === status) ?? STATUS_FILTERS[0]

  // One height across the bar, the search's 28px. The block gives every
  // control here but the search `size="sm"`, which is 28px in ReUI's default
  // style and 24px in Mira; they take the default size instead, Mira's 28px,
  // as the Budgets toolbar does.
  return (
    <div className="flex flex-wrap items-center gap-2 px-(--frame-panel-header-px) py-(--frame-panel-header-py)">
      <Select
        value={status}
        onValueChange={(value) => {
          const next = statusOfValue(value)
          if (next) onStatusChange(next)
        }}
      >
        <SelectTrigger aria-label="Show invoices">
          <SelectValue>
            <StatusMark item={shown} />
            <span className={CAP_BOX}>{shown.label}</span>
            <span className={cn("text-muted-foreground tabular-nums", CAP_BOX)}>
              {counts[shown.value]}
            </span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent
          align="start"
          alignItemWithTrigger={false}
          className="w-auto min-w-(--anchor-width)"
        >
          <SelectGroup>
            <SelectLabel>Show</SelectLabel>
            {STATUS_FILTERS.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {/* Dot, name and count in the status's own light badge. */}
                <Badge
                  variant={STATUS_BADGES[item.value].variant}
                  className={cn(
                    "tabular-nums",
                    STATUS_BADGES[item.value].className
                  )}
                >
                  {item.dot ? (
                    <span
                      aria-hidden="true"
                      className={cn("size-1.5 shrink-0 rounded-full", item.dot)}
                    />
                  ) : null}
                  <span className={CAP_BOX}>{item.label}</span>
                  <span className={cn("opacity-70", CAP_BOX)}>
                    {counts[item.value]}
                  </span>
                </Badge>
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>

      {showSearch ? null : (
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Search customers, contacts and invoices"
          className="sm:hidden"
          onClick={() => {
            setSearchOpen(true)
            requestAnimationFrame(() => searchRef.current?.focus())
          }}
        >
          {UI_ICONS.search}
        </Button>
      )}
      <InputGroup
        className={cn(
          "h-7 min-w-0 max-sm:order-last max-sm:w-full sm:w-72",
          !showSearch && "max-sm:hidden"
        )}
        // Leaving an empty field folds it back into the button on a phone.
        onBlur={(event) => {
          if (
            searchQuery.length === 0 &&
            !event.currentTarget.contains(event.relatedTarget)
          )
            setSearchOpen(false)
        }}
      >
        <InputGroupAddon align="inline-start">
          {UI_ICONS.search}
        </InputGroupAddon>
        <InputGroupInput
          ref={searchRef}
          placeholder="Search invoices, customers…"
          aria-label="Search customers, contacts and invoices"
          aria-keyshortcuts="Meta+K Control+K"
          value={searchQuery}
          onChange={(event) => onSearchChange(event.target.value)}
        />
        <InputGroupAddon align="inline-end">
          {searchQuery.length > 0 ? (
            <InputGroupButton
              aria-label="Clear search"
              size="icon-xs"
              onClick={() => {
                onSearchChange("")
                searchRef.current?.focus()
              }}
            >
              {UI_ICONS.close}
            </InputGroupButton>
          ) : (
            <Kbd className="bg-transparent max-sm:hidden">⌘K</Kbd>
          )}
        </InputGroupAddon>
      </InputGroup>

      {owners.length > 0 ? (
        <Button
          type="button"
          variant="outline"
          aria-label={`Clear owner filter: ${owners.map((id) => OWNERS[id].name).join(", ")}`}
          className="max-w-48 shrink-0 ps-1"
          onClick={() => onOwnersChange([])}
        >
          <PersonAvatar
            person={OWNERS[owners[0]]}
            className="size-5 data-[size=sm]:size-5"
          />
          <span className={CAP_TRUNCATE}>
            {owners.map((id) => OWNERS[id].name.split(" ")[0]).join(", ")}
          </span>
          {UI_ICONS.close}
        </Button>
      ) : null}

      <div
        className={cn(
          "ms-auto flex min-w-0 flex-wrap items-center gap-2",
          AWAIT_WHOLE
        )}
      >
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button type="button" variant="outline" />}
          >
            {UI_ICONS.filter}
            <span className={CAP_BOX}>Filter</span>
            {owners.length > 0 ? (
              <Badge
                variant="primary-light"
                size="sm"
                radius="full"
                className="tabular-nums"
              >
                <span className={CAP_BOX}>{owners.length}</span>
              </Badge>
            ) : null}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Owner</DropdownMenuLabel>
              {OWNER_IDS.map((id) => (
                <DropdownMenuCheckboxItem
                  key={id}
                  checked={owners.includes(id)}
                  closeOnClick={false}
                  onCheckedChange={(checked) =>
                    onOwnersChange(
                      OWNER_IDS.filter((other) =>
                        other === id ? checked : owners.includes(other)
                      )
                    )
                  }
                >
                  <PersonAvatar
                    person={OWNERS[id]}
                    className="size-5 data-[size=sm]:size-5"
                  />
                  {OWNERS[id].name}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuGroup>
            {owners.length > 0 ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={() => onOwnersChange([])}>
                    {UI_ICONS.clearFilter}
                    Clear Filter
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>

        <Select
          value={groupBy}
          onValueChange={(value) => {
            const next = GROUP_BY_OPTIONS.find((item) => item.value === value)
            if (next) onGroupByChange(next.value)
          }}
        >
          <SelectTrigger aria-label="Group rows by" className="w-auto">
            {UI_ICONS.group}
            <SelectValue>
              <span className="text-muted-foreground">Group</span>
              {GROUP_BY_OPTIONS.find((item) => item.value === groupBy)?.label ??
                "None"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false} align="end">
            <SelectGroup>
              {GROUP_BY_OPTIONS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>

        <ToggleGroup
          multiple={false}
          value={[zoom]}
          onValueChange={(value: string[]) => {
            const next = ZOOMS.find((item) => item.value === value[0])
            if (next) onZoomChange(next.value)
          }}
          variant="outline"
          spacing={0}
          aria-label="Timeline window"
        >
          {ZOOMS.map((item) => (
            <ToggleGroupItem key={item.value} value={item.value}>
              <span className={CAP_BOX}>{item.label}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Columns"
              />
            }
          >
            {UI_ICONS.columns}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Show Columns</DropdownMenuLabel>
              {columns.map((column) => (
                <DropdownMenuCheckboxItem
                  key={column.id}
                  checked={column.visible}
                  closeOnClick={false}
                  onCheckedChange={(checked) =>
                    onColumnChange(column.id, checked)
                  }
                >
                  {column.label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        {GROUP_END}
      </div>
    </div>
  )
}
