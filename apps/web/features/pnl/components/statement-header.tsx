import type { RefObject } from "react"
import type { FilterQuery } from "@/components/reui/filters/filters-types"
import {
  FrameDescription,
  FrameHeader,
  FrameTitle,
} from "@/components/reui/frame"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"

import { REPORT_YEAR, type StatementInputs } from "./data"
import { ExportMenu } from "./export-menu"
import { FilterButton, HeaderSearch, VarianceMenu } from "./grid-toolbar"
import { UI_ICONS } from "./icons"
import type { ToneCount } from "./model"
import { CAP_BOX, CAP_TRUNCATE, DotSeparator } from "./value-faces"
import { ViewMenu, type ViewOptions } from "./view-menu"

type Dials = Pick<StatementInputs, "compare" | "tolerance" | "flags">

// The tools sit at the header's right edge, placed by their own width. A
// slow device paints before the last of them has arrived, and the search
// then stepped left as the rest landed (181px at 8x CPU). The group shows
// once its last node, the marker that ends it, is in the document, as the
// app header's does.
const AWAIT_WHOLE = "[&:not(:has(>[data-tools-end]))]:invisible"
/** The marker AWAIT_WHOLE waits for. Not rendered, so it takes no gap. */
const TOOLS_END = <span data-tools-end hidden />

/** The title band: the statement's name and period, every grid tool, then
 *  New Line, which opens the line sheet as a form. Each section's own menu
 *  still adds a line in place. */
export function StatementHeader({
  searchRef,
  search,
  onSearchChange,
  filterQuery,
  onFilterChange,
  dials,
  counts,
  onDialsChange,
  view,
  onViewChange,
  onExpandAll,
  onCollapseAll,
  onReset,
  lineCount,
  onCsv,
  onCopyTable,
  newLineRef,
  onNewLine,
}: {
  searchRef: RefObject<HTMLInputElement | null>
  search: string
  onSearchChange: (value: string) => void
  filterQuery: FilterQuery
  onFilterChange: (query: FilterQuery) => void
  dials: Dials
  /** Full year tones over every line, for the variance menu. */
  counts: ToneCount
  onDialsChange: (next: Partial<Dials>) => void
  view: ViewOptions
  onViewChange: (next: ViewOptions) => void
  onExpandAll: () => void
  onCollapseAll: () => void
  onReset: () => void
  /** Lines in view, for the export menu. */
  lineCount: number
  onCsv: () => void
  onCopyTable: () => void
  /** The button itself, where focus returns from a cancelled form. */
  newLineRef: RefObject<HTMLButtonElement | null>
  onNewLine: () => void
}) {
  return (
    <FrameHeader className="flex-row flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="flex min-w-0 items-center gap-2">
        <FrameTitle className={cn(CAP_BOX, "shrink-0")}>
          P&amp;L Outlook
        </FrameTitle>
        <DotSeparator className="max-sm:hidden" />
        <FrameDescription className={cn(CAP_TRUNCATE, "text-xs max-sm:hidden")}>
          FY {REPORT_YEAR} in $ thousands, closed through September
        </FrameDescription>
      </div>
      <div
        className={cn(
          "flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full sm:shrink-0",
          AWAIT_WHOLE
        )}
      >
        {/* The grid tools read as one control. On a phone the group may
            narrow, so New Line shares its row; the search gives the room. */}
        <ButtonGroup
          aria-label="Grid tools"
          className="max-sm:min-w-0 max-sm:flex-1"
        >
          <HeaderSearch
            searchRef={searchRef}
            value={search}
            onChange={onSearchChange}
          />
          <FilterButton query={filterQuery} onQueryChange={onFilterChange} />
          <VarianceMenu
            compare={dials.compare}
            tolerance={dials.tolerance}
            flags={dials.flags}
            counts={counts}
            onCompareChange={(compare) => onDialsChange({ compare })}
            onToleranceChange={(tolerance) => onDialsChange({ tolerance })}
            onFlagsChange={(flags) => onDialsChange({ flags })}
          />
          <ViewMenu
            view={view}
            onViewChange={onViewChange}
            onExpandAll={onExpandAll}
            onCollapseAll={onCollapseAll}
            onReset={onReset}
          />
          <ExportMenu
            count={lineCount}
            onCsv={onCsv}
            onCopyTable={onCopyTable}
          />
        </ButtonGroup>
        {/* On a phone, the glyph alone, still named. */}
        <Button
          ref={newLineRef}
          type="button"
          aria-label="New Line"
          className="max-sm:aspect-square max-sm:px-0"
          onClick={onNewLine}
        >
          {UI_ICONS.plus}
          <span className="max-sm:sr-only">New Line</span>
        </Button>
        {TOOLS_END}
      </div>
    </FrameHeader>
  )
}
