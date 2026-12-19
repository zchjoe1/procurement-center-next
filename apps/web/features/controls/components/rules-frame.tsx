"use no memo"

import { useMemo, useState } from "react"
import {
  DataGrid,
  dataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTableDndRows } from "@/components/reui/data-grid/data-grid-table-dnd-rows"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { type DragEndEvent, type UniqueIdentifier } from "@dnd-kit/core"
import { useTable, type RowSelectionState } from "@tanstack/react-table"

import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Separator } from "@/components/ui/separator"

import { type Rule } from "./data"
import type { FirewallActions } from "./firewall"
import { UI_ICONS } from "./icons"
import { createRuleColumns, RulesNowContext } from "./rule-columns"
import { HEADER_ROW } from "./sheet-parts"

export function RulesFrame({
  rules,
  now,
  actions,
}: {
  rules: Rule[]
  now: number
  actions: FirewallActions
}) {
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})

  const dataIds = useMemo<UniqueIdentifier[]>(
    () => rules.map((rule) => rule.id),
    [rules]
  )
  const columns = useMemo(
    () => createRuleColumns({ total: rules.length, actions }),
    [rules.length, actions]
  )

  const table = useTable({
    features: dataGridFeatures,
    // Every rule renders: the data is already the page.
    manualPagination: true,
    data: rules,
    columns,
    getRowId: (row) => row.id,
    state: { rowSelection },
    onRowSelectionChange: setRowSelection,
    enableRowSelection: true,
  })

  // A deleted rule leaves the selection with it.
  const selected = rules
    .filter((rule) => rowSelection[rule.id])
    .map((rule) => rule.id)
  const enabledCount = rules.filter((rule) => rule.enabled).length

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    actions.reorderRule(dataIds.indexOf(active.id), dataIds.indexOf(over.id))
  }

  return (
    <RulesNowContext.Provider value={now}>
      <DataGrid
        table={table}
        recordCount={rules.length}
        emptyMessage={
          <Empty className="py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">{UI_ICONS.rules}</EmptyMedia>
              <EmptyTitle>No Rules</EmptyTitle>
              <EmptyDescription>
                Lists and safeguards still judge every action.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                type="button"
                variant="outline"
                onClick={(event) => actions.newRule(event.currentTarget)}
              >
                {UI_ICONS.plus}
                New Rule
              </Button>
            </EmptyContent>
          </Empty>
        }
        tableLayout={{
          dense: true,
          rowsDraggable: true,
          rowBorder: true,
          columnsResizable: false,
          columnsMovable: false,
          columnsVisibility: false,
          width: "fixed",
        }}
        tableClassNames={{
          edgeCell:
            "first:ps-(--frame-panel-header-px) last:pe-(--frame-panel-header-px)",
          headerRow: HEADER_ROW,
          bodyRow: "data-dragging:[&>td]:border-t",
        }}
      >
        <Frame id="devops-4-rules" dense spacing="default" className="w-full">
          <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-px">
              <FrameTitle>Rules</FrameTitle>
              <FrameDescription className="text-xs tabular-nums">
                {`${enabledCount} of ${rules.length} on, first match wins`}
              </FrameDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={rules.length === 0}
              onClick={actions.exportRules}
            >
              {UI_ICONS.json}
              <span className="max-sm:sr-only">Export</span>
            </Button>
          </FrameHeader>

          <FramePanel className="p-0">
            {selected.length > 0 ? (
              <>
                {/* Bulk bar: rules are policy, so it switches and deletes. */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/40 px-(--frame-panel-header-px) py-2">
                  <span className="text-sm font-medium text-foreground tabular-nums">
                    {selected.length} selected
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => actions.setRulesEnabled(selected, true)}
                    >
                      {UI_ICONS.play}
                      Enable
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => actions.setRulesEnabled(selected, false)}
                    >
                      {UI_ICONS.pause}
                      Disable
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={(event) =>
                        actions.requestDeleteRules(
                          selected,
                          event.currentTarget
                        )
                      }
                    >
                      {UI_ICONS.trash}
                      Delete
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setRowSelection({})}
                    >
                      Clear
                    </Button>
                  </div>
                </div>
                <Separator />
              </>
            ) : null}

            <DataGridScrollArea>
              <DataGridTableDndRows
                dataIds={dataIds}
                handleDragEnd={handleDragEnd}
              />
            </DataGridScrollArea>
          </FramePanel>
        </Frame>
      </DataGrid>
    </RulesNowContext.Provider>
  )
}
