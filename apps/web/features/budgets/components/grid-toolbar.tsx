import { useState, type RefObject } from "react"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnVisibility } from "@/components/reui/data-grid/data-grid-column-visibility"
import { type Table } from "@tanstack/react-table"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { type GridRow, type GroupBy } from "./budget-rows"
import { UI_ICONS } from "./icons"
import { CAP_BOX } from "./value-faces"

const ALL = "all"
const ALL_CATEGORY = "__all__"

/** One queue at a time, each ending in a decision: cover what runs over,
 *  release what comes in under, settle what finishes late. */
export type LineView = "over" | "under" | "late" | "out" | "low" | "near" | "ok" | "na"

const LINE_VIEWS: LineView[] = ["over", "under", "late", "out", "low", "near", "ok", "na"]

export type Density = "compact" | "comfortable"

/** Each queue's dot in the tone its lines carry in the grid. */
const VIEWS: { value: LineView | typeof ALL; label: string; dot?: string }[] = [
  { value: ALL, label: "All" },
  { value: "over", label: "Over Budget", dot: "bg-destructive" },
  { value: "under", label: "Under Budget", dot: "bg-success" },
  { value: "late", label: "Late", dot: "bg-warning" },
]

/** 库存页的五档：warn/watch 拆出「接近安全」。圆点颜色与表格徽章一致：
 *  low 红、warn/watch 黄、ok 绿。财务 demo 仍用上面的 VIEWS。 */
const INV_VIEWS: { value: LineView | typeof ALL; label: string; dot?: string }[] = [
  { value: ALL, label: "全部" },
  { value: "out", label: "缺货", dot: "bg-destructive" },
  { value: "low", label: "低于安全", dot: "bg-destructive" },
  { value: "near", label: "接近安全", dot: "bg-warning" },
  { value: "ok", label: "充足", dot: "bg-success" },
  { value: "na", label: "未设安全", dot: "bg-muted-foreground" },
]

/** A view's tone dot and name, on a chip or in the phone's menu, where an
 *  empty dot slot keeps the names on one edge. */
function ViewFace({
  item,
  aligned = false,
}: {
  item: (typeof VIEWS)[number]
  aligned?: boolean
}) {
  return (
    <>
      {item.dot || aligned ? (
        <span
          aria-hidden="true"
          className={cn("size-2 shrink-0 rounded-full", item.dot)}
        />
      ) : null}
      <span className={CAP_BOX}>{item.label}</span>
    </>
  )
}

const GROUPS: { value: GroupBy; label: string }[] = [
  { value: "workstream", label: "Workstream" },
  { value: "vendor", label: "Vendor" },
]

const viewOf = (value: string | undefined): LineView | null =>
  LINE_VIEWS.find((id) => id === value) ?? null

const groupOf = (value: string | null): GroupBy | null =>
  GROUPS.find((item) => item.value === value)?.value ?? null

const DENSITY_LABEL: Record<Density, string> = {
  compact: "Compact rows",
  comfortable: "Comfortable rows",
}

interface GridToolbarProps {
  searchRef: RefObject<HTMLInputElement | null>
  searchQuery: string
  onSearchChange: (value: string) => void
  view: LineView | null
  onViewChange: (view: LineView | null) => void
  groupBy: GroupBy
  onGroupByChange: (groupBy: GroupBy) => void
  density: Density
  onDensityChange: (density: Density) => void
  /** The grid, for the Columns menu. */
  table: Table<DataGridFeatures, GridRow>
  /** 库存页：中文视图档 + 分类下拉 + 中文搜索。财务 demo 不传。 */
  inventory?: boolean
  invCategory?: string | null
  invCategories?: string[]
  onInvCategoryChange?: (category: string | null) => void
}

// The search and what follows it sit at the bar's right edge, placed by
// their own width. A slow device paints before the last control has
// arrived, and the search then stepped left as the rest landed (159px at 8x
// CPU). The bar shows once its last node, the marker that ends it, is in
// the document, as the app header's actions do; its height is its own, so
// nothing under it waits.
const AWAIT_WHOLE = "[&:not(:has(>[data-toolbar-end]))]:invisible"
/** The marker AWAIT_WHOLE waits for. Not rendered, so it takes no gap. */
const TOOLBAR_END = <span data-toolbar-end hidden />

export function GridToolbar({
  searchRef,
  searchQuery,
  onSearchChange,
  view,
  onViewChange,
  groupBy,
  onGroupByChange,
  density,
  onDensityChange,
  table,
  inventory = false,
  invCategory = null,
  invCategories = [],
  onInvCategoryChange,
}: GridToolbarProps) {
  // On a phone the field folds into a square button until it is used.
  const [searchOpen, setSearchOpen] = useState(false)
  const showSearch = searchOpen || searchQuery.length > 0
  const views = inventory ? INV_VIEWS : VIEWS
  const shownView =
    views.find((item) => item.value === (view ?? ALL)) ?? views[0]

  // One height across the bar, the search's 28px. The block gives every
  // control here but the search `size="sm"`, which is 28px in ReUI's default
  // style and 24px in Mira; they take the default size instead, Mira's 28px.
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 px-(--frame-panel-header-px) py-(--frame-panel-header-py)",
        AWAIT_WHOLE
      )}
    >
      <ToggleGroup
        multiple={false}
        value={[view ?? ALL]}
        onValueChange={(value: string[]) => {
          const next = value[0]
          // Pressing the pressed view keeps it; the group never empties.
          if (next) onViewChange(viewOf(next))
        }}
        variant="outline"
        aria-label={inventory ? "按状态筛选" : "Show lines"}
        className="max-sm:hidden"
      >
        {views.map((item) => (
          <ToggleGroupItem key={item.value} value={item.value}>
            <ViewFace item={item} />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {/* A phone picks the view from a menu beside the category filter. */}
      <Select
        value={view ?? ALL}
        onValueChange={(value) => onViewChange(viewOf(value ?? undefined))}
      >
        <SelectTrigger
          aria-label={inventory ? "按状态筛选" : "Show lines"}
          className="min-w-[4.5rem] sm:hidden"
        >
          <SelectValue>
            {shownView.dot ? (
              <span
                aria-hidden="true"
                className={cn("size-2 shrink-0 rounded-full", shownView.dot)}
              />
            ) : null}
            <span>{shownView.label}</span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false}>
          <SelectGroup>
            {views.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                <ViewFace item={item} aligned />
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>

      {inventory ? (
        <Select
          value={invCategory ?? ALL_CATEGORY}
          items={[
            { value: ALL_CATEGORY, label: "全部分类" },
            ...invCategories.map((category) => ({ value: category, label: category })),
          ]}
          onValueChange={(value) =>
            onInvCategoryChange?.(value === ALL_CATEGORY ? null : value)
          }
        >
          <SelectTrigger aria-label="按分类筛选" className="min-w-[6rem]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              <SelectItem value={ALL_CATEGORY}>全部分类</SelectItem>
              {invCategories.map((category) => (
                <SelectItem key={category} value={category}>
                  {category}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      ) : (
        <Select
          value={groupBy}
          items={GROUPS}
          onValueChange={(value) => {
            const next = groupOf(value)
            if (next) onGroupByChange(next)
          }}
        >
          <SelectTrigger aria-label="Group lines by">
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {GROUPS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      )}

      {showSearch ? null : (
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={inventory ? "搜索物料" : "Search lines, vendors and people"}
          className="ms-auto sm:hidden"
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
          "h-7 w-full max-sm:order-last sm:ms-auto sm:w-36 xl:w-56",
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
          placeholder={inventory ? "搜索物料名称 / 规格 / 分类…" : "Line, vendor or person..."}
          aria-label={inventory ? "搜索物料" : "Search lines, vendors and people"}
          value={searchQuery}
          onChange={(event) => onSearchChange(event.target.value)}
        />
        {searchQuery.length > 0 ? (
          <InputGroupAddon align="inline-end">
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
          </InputGroupAddon>
        ) : null}
      </InputGroup>

      <ToggleGroup
        multiple={false}
        value={[density]}
        onValueChange={(value: string[]) => {
          const next = value[0]
          if (next === "compact" || next === "comfortable")
            onDensityChange(next)
        }}
        variant="outline"
        aria-label="Row density"
        className={cn("shrink-0 max-md:hidden", showSearch && "max-sm:ms-auto")}
      >
        {(["compact", "comfortable"] as const).map((item) => (
          <Tooltip key={item}>
            <TooltipTrigger
              render={
                <ToggleGroupItem
                  value={item}
                  aria-label={DENSITY_LABEL[item]}
                  // Icon only, so as wide as it is tall. The glyph is 14px,
                  // as in Columns and the search beside it; the toggle's
                  // own default is 16px.
                  className="aspect-square px-0 [&_svg:not([class*='size-'])]:size-3.5"
                />
              }
            >
              {item === "compact" ? UI_ICONS.compact : UI_ICONS.comfortable}
            </TooltipTrigger>
            <TooltipContent>{DENSITY_LABEL[item]}</TooltipContent>
          </Tooltip>
        ))}
      </ToggleGroup>

      <DataGridColumnVisibility
        table={table}
        trigger={
          <Button
            variant="outline"
            className="shrink-0 max-md:hidden max-xl:aspect-square max-xl:px-0"
          >
            {UI_ICONS.columns}
            <span className="max-xl:sr-only">{inventory ? "列显示" : "Columns"}</span>
          </Button>
        }
      />
      {TOOLBAR_END}
    </div>
  )
}
