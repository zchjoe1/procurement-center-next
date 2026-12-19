import { useState } from "react"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import {
  CLOSED_THROUGH,
  COMPARE_LABEL,
  SECTION_BY_ID,
  type CompareBase,
  type Confidence,
  type Note,
} from "./data"
import { formatMoney, formatMoneyChange, formatPct } from "./format"
import { UI_ICONS } from "./icons"
import type { LineFigures } from "./model"
import { MonthTiles } from "./sheet-charts"
import {
  CAP_BOX,
  CAP_TRUNCATE,
  DotSeparator,
  OwnerFace,
  SectionFace,
  ShareBar,
  TONE_LABEL,
  TONE_TEXT,
  ToneGlyph,
  VarianceGauge,
} from "./value-faces"
import {
  HEADER_BAND,
  ID,
  SHEET_BODY,
  SHEET_FOOTER,
  SHEET_SURFACE,
  SHEET_TABS,
  type SheetTab,
} from "./line-sheet-shared"
import {
  CloseButton,
  ConfidenceSelect,
  FactGroup,
  FramedSection,
  Stat,
} from "./line-sheet-parts"
import { NoteForm, NoteList } from "./line-sheet-note"

// ── View ──

export function LineView({
  item,
  compare,
  tolerance,
  onEdit,
  onRemove,
  onConfidenceChange,
  onAddNote,
  onRemoveNote,
}: {
  item: LineFigures
  compare: CompareBase
  tolerance: number
  onEdit: () => void
  onRemove: () => void
  onConfidenceChange: (value: Confidence) => void
  onAddNote: (month: number, text: string) => void
  onRemoveNote: (note: Note) => void
}) {
  const [tab, setTab] = useState<SheetTab>("overview")
  const { line } = item
  const section = SECTION_BY_ID.get(line.section)
  const base = COMPARE_LABEL[compare]
  const tabLabel: Record<SheetTab, string> = {
    overview: "Overview",
    months: "Months",
    notes: "Notes",
  }

  return (
    <>
      <div className={HEADER_BAND}>
        <div className="flex h-7 items-center justify-between gap-2">
          <SheetTitle className={cn("min-w-0", CAP_TRUNCATE)}>
            {line.label}
          </SheetTitle>
          <CloseButton />
        </div>
        <SheetDescription
          render={<div />}
          className="flex h-5 min-w-0 items-center gap-2"
        >
          <span className="min-w-0 shrink-0 text-foreground">
            <SectionFace section={line.section} surface={SHEET_SURFACE} />
          </span>
          <DotSeparator />
          <span
            className={cn(
              "flex shrink-0 items-center gap-1",
              TONE_TEXT[item.tone]
            )}
          >
            <ToneGlyph tone={item.tone} className="[&_svg]:size-3.5" />
            <span className={CAP_BOX}>{TONE_LABEL[item.tone]}</span>
          </span>
          <DotSeparator />
          <span className="min-w-0">
            <OwnerFace ownerId={line.ownerId} short />
          </span>
        </SheetDescription>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          const next = SHEET_TABS.find((entry) => entry === value)
          if (next) setTab(next)
        }}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        {/* Pinned above the scrolling body; the line sits on the band's rule. */}
        <div className="shrink-0 border-b px-5">
          <TabsList
            variant="line"
            className="-mb-px no-scrollbar h-10! max-w-full gap-5 overflow-x-auto bg-transparent p-0"
          >
            {SHEET_TABS.map((entry) => (
              <TabsTrigger
                key={entry}
                value={entry}
                className="h-full! flex-none gap-1.5 px-0 after:-bottom-px!"
              >
                {tabLabel[entry]}
                {entry === "notes" && line.notes.length > 0 && (
                  <Badge variant="secondary">{line.notes.length}</Badge>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <div className={SHEET_BODY}>
          <div className="flex flex-col gap-5 px-5 py-5">
            <TabsContent value="overview" className="flex flex-col gap-5">
              {/* Two across on a phone: a 24px figure is up to 89px, and a
                  third of the phone's sheet is 90. */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Stat
                  label="Outlook"
                  value={formatMoney(item.outlook)}
                  meta={`${formatMoney(item.closed)} closed`}
                />
                <Stat
                  label={`vs ${base}`}
                  value={formatPct(item.variancePct)}
                  tone={TONE_TEXT[item.tone]}
                  meta={formatMoneyChange(item.variance)}
                />
                <Stat
                  label="Confidence"
                  value={
                    <ConfidenceSelect
                      id={`${ID}-view-confidence`}
                      value={line.confidence}
                      onChange={onConfidenceChange}
                      compact
                    />
                  }
                  meta="Of the open months"
                />
              </div>
              <FramedSection
                title="Full Year"
                hint={`Outlook against ${base.toLowerCase()}`}
              >
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <ShareBar
                      value={item.outlook}
                      base={item.baseFy}
                      tone={item.tone}
                    />
                    <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
                      <span>
                        {base} {formatMoney(item.baseFy)}
                      </span>
                      <span>Outlook {formatMoney(item.outlook)}</span>
                    </div>
                  </div>
                  <VarianceGauge
                    pct={item.variancePct}
                    tolerance={tolerance}
                    better={item.better}
                  />
                </div>
              </FramedSection>
              <FramedSection
                title="Details"
                hint="Who owns the line and its plan."
              >
                <FactGroup
                  facts={[
                    [
                      "Owner",
                      <OwnerFace
                        key="owner"
                        ownerId={line.ownerId}
                        size="sm"
                      />,
                    ],
                    [
                      "Section",
                      <SectionFace
                        key="section"
                        section={line.section}
                        surface={SHEET_SURFACE}
                      />,
                    ],
                    [
                      "Reads",
                      item.better === "up"
                        ? line.contra
                          ? "Less is better, it comes off revenue"
                          : "Higher is better"
                        : "Lower is better",
                    ],
                    ["Budget", formatMoney(item.budgetFy)],
                    [
                      "Prior Year",
                      line.custom ? "New this year" : formatMoney(item.priorFy),
                    ],
                    ["Section Scope", section?.scope ?? ""],
                  ]}
                />
              </FramedSection>
            </TabsContent>

            <TabsContent value="months" className="flex flex-col gap-5">
              <FramedSection
                title="Months"
                hint={`Each month vs ${base.toLowerCase()}, beyond ${tolerance}% flagged`}
              >
                <MonthTiles figures={item} />
              </FramedSection>
            </TabsContent>

            <TabsContent value="notes" className="flex flex-col gap-5">
              <FramedSection
                title="Variance Notes"
                hint="Why a month moved."
                flush
              >
                <NoteList notes={line.notes} onRemove={onRemoveNote} />
              </FramedSection>
              <FramedSection
                title="Add Note"
                hint="Shared with the line's owner."
              >
                <NoteForm defaultMonth={CLOSED_THROUGH} onAdd={onAddNote} />
              </FramedSection>
            </TabsContent>
          </div>
        </div>

        {/* Pinned under the tabs: edit first, the destructive action apart. */}
        <div className={SHEET_FOOTER}>
          <Button type="button" variant="outline" onClick={onEdit}>
            {UI_ICONS.edit}
            <span className={CAP_BOX}>Edit Line</span>
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="ms-auto"
            onClick={onRemove}
          >
            {UI_ICONS.trash}
            <span className={CAP_BOX}>Remove Line</span>
          </Button>
        </div>
      </Tabs>
    </>
  )
}
