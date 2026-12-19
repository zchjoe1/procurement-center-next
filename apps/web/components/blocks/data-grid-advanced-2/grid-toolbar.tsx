import { type RefObject } from "react"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { ColumnsMenu } from "./columns-menu"
import { UI_ICONS } from "./icons"
import { SettingsMenu, type GridSettings, type GridView } from "./settings-menu"

/** All is a sentinel, not this tree's depth: the walk stops where data does. */
export const EXPAND_ALL = Number.MAX_SAFE_INTEGER

/** Tree depth presets: each opens every place above its level. A name starts
 *  with its visible label, so voice control finds "1" or "All". */
export const DEPTH_OPTIONS = [
  {
    level: 0,
    label: "Collapse",
    hint: "Collapse to Global",
    name: "Collapse to Global",
  },
  { level: 1, label: "1", hint: "Show markets", name: "1, show markets" },
  {
    level: 2,
    label: "2",
    hint: "Show sub-regions",
    name: "2, show sub-regions",
  },
  {
    level: EXPAND_ALL,
    label: "All",
    hint: "Show every store",
    name: "All, show every store",
  },
]

/** Tree view only: which preset the tree matches, null once a row is toggled
 *  by hand, so the control never claims a state the tree is not in. */
export interface TreeDepth {
  level: number | null
  onLevelChange: (level: number) => void
  /** Nothing matches the query: no preset has a tree to act on. */
  disabled: boolean
}

function DepthControl({ level, onLevelChange, disabled }: TreeDepth) {
  return (
    <ToggleGroup
      multiple={false}
      value={level === null || disabled ? [] : [String(level)]}
      disabled={disabled}
      onValueChange={(value: string[]) => {
        const next = DEPTH_OPTIONS.find(
          (option) => String(option.level) === value[0]
        )
        if (next) onLevelChange(next.level)
      }}
      variant="outline"
      spacing={0}
      aria-label="Tree depth"
      // Phones give it a line of its own, so the icons keep the flat layout.
      className="max-sm:w-full"
    >
      {DEPTH_OPTIONS.map((option) => (
        <Tooltip key={option.level}>
          <TooltipTrigger
            render={
              <ToggleGroupItem
                value={String(option.level)}
                aria-label={option.name}
                // The icon group's outline face; pressed reads as Filters does.
                className="border-border bg-background text-muted-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50 data-pressed:bg-muted data-pressed:text-foreground dark:data-pressed:bg-input/50 tabular-nums max-sm:flex-1"
              />
            }
          >
            {option.label}
          </TooltipTrigger>
          <TooltipContent>{option.hint}</TooltipContent>
        </Tooltip>
      ))}
    </ToggleGroup>
  )
}

export interface GridToolbarProps {
  /** Under the selection bar: kept in place, so the band holds its height. */
  concealed: boolean
  searchRef: RefObject<HTMLInputElement | null>
  searchQuery: string
  onSearchChange: (value: string) => void
  filterOpen: boolean
  onFilterOpenChange: (open: boolean) => void
  activeFilterCount: number
  visibleColumns: string[]
  onVisibleColumnsChange: (ids: string[]) => void
  settings: GridSettings
  onSettingsChange: (patch: Partial<GridSettings>) => void
  onViewChange: (view: GridView) => void
  /** Set in the tree view only. */
  depth: TreeDepth | null
  onResetColumns: () => void
  onExport: () => void
  onCreate: (origin: HTMLElement) => void
}

/** Search, the tree's depth presets, the view's icon group and the primary
 *  action; depth sits before the group, so a view switch moves no icon. */
export function GridToolbar({
  concealed,
  searchRef,
  searchQuery,
  onSearchChange,
  filterOpen,
  onFilterOpenChange,
  activeFilterCount,
  visibleColumns,
  onVisibleColumnsChange,
  settings,
  onSettingsChange,
  onViewChange,
  depth,
  onResetColumns,
  onExport,
  onCreate,
}: GridToolbarProps) {
  return (
    <div
      inert={concealed || undefined}
      className={cn(
        "flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full",
        concealed && "invisible"
      )}
    >
      {/* The field gives the count chip its room, so the band never reflows. */}
      <InputGroup
        className={cn("w-full", activeFilterCount > 0 ? "sm:w-48" : "sm:w-56")}
      >
        <InputGroupAddon align="inline-start">
          {UI_ICONS.search}
        </InputGroupAddon>
        <InputGroupInput
          ref={searchRef}
          placeholder="Search stores..."
          aria-label="Search stores"
          value={searchQuery}
          onChange={(event) => onSearchChange(event.target.value)}
        />
        {searchQuery.length > 0 ? (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              aria-label="Clear search"
              size="icon-xs"
              onClick={() => onSearchChange("")}
            >
              {UI_ICONS.close}
            </InputGroupButton>
          </InputGroupAddon>
        ) : null}
      </InputGroup>
      {depth ? <DepthControl {...depth} /> : null}
      <ButtonGroup aria-label="View">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="outline"
                // With filters set, the segment widens for its count chip.
                size={activeFilterCount > 0 ? "default" : "icon"}
                // The group's outline fill at rest; pressed reads as an open menu.
                className="aria-pressed:bg-muted aria-pressed:text-foreground dark:aria-pressed:bg-input/50"
                aria-label={
                  activeFilterCount > 0
                    ? `Filters, ${activeFilterCount} active`
                    : "Filters"
                }
                aria-pressed={filterOpen}
                onClick={() => onFilterOpenChange(!filterOpen)}
              />
            }
          >
            {UI_ICONS.filter}
            {activeFilterCount > 0 ? (
              <Badge
                variant="primary-light"
                aria-hidden="true"
                className="tabular-nums"
              >
                {activeFilterCount}
              </Badge>
            ) : null}
          </TooltipTrigger>
          <TooltipContent>Filters</TooltipContent>
        </Tooltip>
        <ColumnsMenu
          value={visibleColumns}
          onValueChange={onVisibleColumnsChange}
        />
        <SettingsMenu
          settings={settings}
          onChange={onSettingsChange}
          onViewChange={onViewChange}
          onReset={onResetColumns}
        />
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Export"
                onClick={onExport}
              />
            }
          >
            {UI_ICONS.download}
          </TooltipTrigger>
          <TooltipContent>Export</TooltipContent>
        </Tooltip>
      </ButtonGroup>
      <Button
        type="button"
        className="max-sm:ms-auto"
        onClick={(event) => onCreate(event.currentTarget)}
      >
        {UI_ICONS.plus}
        New Store
      </Button>
    </div>
  )
}