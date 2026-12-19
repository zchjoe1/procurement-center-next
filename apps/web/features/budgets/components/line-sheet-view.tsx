import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SheetClose,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import { vendorNameOf } from "./budget-math"
import { WORKSTREAMS, type Change, type Line } from "./data"
import { UI_ICONS } from "./icons"
import { ActivityTab } from "./line-sheet-activity"
import { DecisionTab } from "./line-sheet-decision"
import { defaultDecisionOf } from "./line-sheet-decision-parts"
import { CloseButton } from "./line-sheet-parts"
import {
  DECISION_FORM_ID,
  SHEET_BODY,
  SHEET_FOOTER,
  TABS,
  type Decision,
  type SheetActions,
  type SheetTab,
} from "./line-sheet-shared"
import { OverviewTab } from "./line-sheet-overview"
import { LineMark, StatusBadge } from "./value-faces"

// ── The view ──

export function LineViewPanel({
  line,
  lines,
  tab,
  decision,
  changes,
  reserve,
  actions,
}: {
  line: Line
  lines: Line[]
  tab: SheetTab
  decision?: Decision
  changes: Change[]
  reserve: number
  actions: SheetActions
}) {
  // The vendor's other lines when it has any, else the workstream's.
  const sameVendor = line.ownerId
    ? []
    : lines.filter(
        (item) => item.id !== line.id && item.vendorId === line.vendorId
      )
  const related =
    sameVendor.length > 0
      ? sameVendor
      : lines.filter(
          (item) => item.id !== line.id && item.workstream === line.workstream
        )
  const relatedTitle = sameVendor.length > 0 ? "Same Vendor" : "Same Workstream"
  const initialDecision = decision ?? defaultDecisionOf(line)

  return (
    <>
      {/* Header band: who does it, the line and its status, menu and close. */}
      {/* py-3.5 because the mark sits 2px inside the title line: its ink
          lands 16px from every edge, as on the footer. */}
      <div className="flex shrink-0 flex-col gap-3 border-b px-4 py-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <LineMark line={line} />
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex min-w-0 items-center gap-2">
                <SheetTitle className="min-w-0 truncate">
                  {line.name}
                </SheetTitle>
                <StatusBadge status={line.status} />
              </div>
              {/* Read aloud only: the grid row already shows both. */}
              <SheetDescription className="sr-only">
                {WORKSTREAMS[line.workstream].label}, {vendorNameOf(line)}
              </SheetDescription>
            </div>
          </div>
          {/* Lifted once so the pair's ink tops meet the title's cap line. */}
          <div className="-mt-0.5 flex shrink-0 items-center">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="More actions"
                    className="-me-1.25 text-muted-foreground hover:bg-transparent hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-foreground dark:hover:bg-transparent"
                  />
                }
              >
                {UI_ICONS.more}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Line</DropdownMenuLabel>
                  <DropdownMenuItem
                    onClick={() => actions.onEditLine(line.id, line.id)}
                  >
                    {UI_ICONS.edit}
                    Edit Line
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => actions.onTabChange("activity")}
                  >
                    {UI_ICONS.hours}
                    View Activity
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => actions.onRemoveLine(line.id)}
                  >
                    {UI_ICONS.trash}
                    Delete Line
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <CloseButton />
          </div>
        </div>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          const next = TABS.find((item) => item.value === value)
          if (next) actions.onTabChange(next.value)
        }}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        {/* Under the header, over the scrolling body. */}
        <div className="shrink-0 px-4 pt-4">
          <TabsList>
            {TABS.map((item) => (
              <TabsTrigger key={item.value} value={item.value}>
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <div className={SHEET_BODY}>
          <div className="flex flex-col gap-4 p-4">
            <TabsContent value="overview" className="flex flex-col gap-4">
              <OverviewTab
                line={line}
                related={related}
                relatedTitle={relatedTitle}
                onOpenLine={actions.onOpenLine}
                onDecide={() => actions.onTabChange("decision")}
              />
            </TabsContent>
            <TabsContent value="decision" className="flex flex-col gap-4">
              <DecisionTab
                key={`${line.id}-${initialDecision}`}
                line={line}
                workstream={lines.filter(
                  (item) => item.workstream === line.workstream
                )}
                changes={changes}
                reserve={reserve}
                initial={initialDecision}
                onDecide={(draft) => actions.onDecide(line.id, draft)}
              />
            </TabsContent>
            <TabsContent value="activity" className="flex flex-col gap-4">
              <ActivityTab line={line} changes={changes} />
            </TabsContent>
          </div>
        </div>

        {/* The footer is a muted band: its secondary buttons are outlined. */}
        <div className={SHEET_FOOTER}>
          <SheetClose
            render={
              <Button type="button" variant="outline" className="me-auto" />
            }
          >
            Close
          </SheetClose>
          {/* Keyed apart: reusing one element let the click that switches
              to Decision land as its submit. */}
          {tab === "decision" ? (
            <Button
              key="save"
              type="submit"
              form={DECISION_FORM_ID}
              disabled={initialDecision === null}
            >
              {UI_ICONS.check}
              Save Decision
            </Button>
          ) : tab === "overview" ? (
            <Button
              key="decide"
              type="button"
              onClick={() => actions.onTabChange("decision")}
            >
              {UI_ICONS.forecast}
              Decide
            </Button>
          ) : (
            <Button
              key="edit"
              type="button"
              onClick={() => actions.onEditLine(line.id, line.id)}
            >
              {UI_ICONS.edit}
              Edit Line
            </Button>
          )}
        </div>
      </Tabs>
    </>
  )
}
