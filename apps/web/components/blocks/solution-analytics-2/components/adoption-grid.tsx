"use client"

import { useCallback, useMemo, useState, type ComponentProps } from "react"
import { Badge } from "@/components/reui/badge"
import {
  DataGrid,
  DataGridContainer,
  dataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import {
  DataGridTable,
  DataGridTableFootRow,
  DataGridTableFootRowCell,
} from "@/components/reui/data-grid/data-grid-table"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import {
  useTable,
  type ColumnVisibilityState,
  type ExpandedState,
} from "@tanstack/react-table"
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
  Field,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  createAdoptionColumns,
  MomentumValue,
  type FeatureAction,
} from "./adoption-grid-columns"
import {
  ADOPTION_STATUS_OPTIONS,
  AREA_ORDER,
  FEATURE_AREAS,
  FEATURE_UNITS,
  formatEventCount,
  getFeatureSearchBlob,
  sumEvents,
  weightedMomentum,
  type AdoptionRow,
  type AdoptionStatus,
  type AreaGroupRow,
  type FeatureRow,
  type FeatureUnit,
} from "./adoption-grid-data"
import { SEGMENT_LABELS, type SegmentFilter } from "./data"
import { DownloadIcon, SearchIcon, XIcon, ActivityIcon, Settings2Icon, CheckIcon } from "lucide-react"

type TableDensity = "compact" | "comfortable"

type AdoptionColumnKey = "owner" | "cohort" | "status" | "momentum" | "active"

const TABLE_DENSITY_OPTIONS: { value: TableDensity; label: string }[] = [
  { value: "compact", label: "Compact" },
  { value: "comfortable", label: "Comfortable" },
]

const DISPLAY_COLUMN_OPTIONS: { key: AdoptionColumnKey; label: string }[] = [
  { key: "owner", label: "Owner" },
  { key: "cohort", label: "Cohort" },
  { key: "status", label: "Status" },
  { key: "momentum", label: "Momentum" },
  { key: "active", label: "Last Active" },
]

function buildAdoptionRows(features: FeatureUnit[]): AreaGroupRow[] {
  return AREA_ORDER.map((areaId) => {
    const area = FEATURE_AREAS.find((item) => item.id === areaId)!

    const subRows: FeatureRow[] = features
      .filter((feature) => feature.areaId === areaId)
      .map((feature) => ({
        kind: "feature",
        id: feature.id,
        area,
        feature,
      }))

    const row: AreaGroupRow = {
      kind: "area",
      id: areaId,
      area,
      subRows,
    }

    return row
  }).filter((row) => (row.subRows?.length ?? 0) > 0)
}

function getExpandedAreaState(rows: AreaGroupRow[]): ExpandedState {
  return rows.reduce<Record<string, boolean>>((expanded, row) => {
    expanded[row.id] = true
    return expanded
  }, {})
}

function isExpanded(expanded: ExpandedState, rowId: string) {
  if (expanded === true) return true
  return expanded[rowId] === true
}

function AdoptionMetric({
  label,
  value,
  variant = "secondary",
}: {
  label: string
  value: string
  variant?: ComponentProps<typeof Badge>["variant"]
}) {
  return (
    <div className="flex min-w-0 items-center gap-2 sm:border-l sm:pl-3 sm:first:border-l-0 sm:first:pl-0">
      <span className="text-muted-foreground truncate text-xs font-medium">
        {label}
      </span>
      <Badge variant={variant} className="tabular-nums">
        {value}
      </Badge>
    </div>
  )
}

export function AdoptionByAreaGrid({
  segmentFilter,
  onSegmentFilterChange,
  exporting,
  onExportReport,
  onToast,
}: {
  segmentFilter: SegmentFilter
  onSegmentFilterChange: (segment: SegmentFilter) => void
  exporting: boolean
  onExportReport: () => void
  onToast: (title: string, description: string) => void
}) {
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedStatus, setSelectedStatus] = useState<AdoptionStatus[]>([])
  const [tableDensity, setTableDensity] = useState<TableDensity>("comfortable")
  const [visibleColumns, setVisibleColumns] = useState<
    Record<AdoptionColumnKey, boolean>
  >({
    owner: true,
    cohort: false,
    status: true,
    momentum: true,
    active: true,
  })
  const [expandedRows, setExpandedRows] = useState<ExpandedState>(() => {
    // Start collapsed; open only the first area as a preview.
    const [firstArea] = buildAdoptionRows(FEATURE_UNITS)
    return firstArea ? { [firstArea.id]: true } : {}
  })

  const filteredFeatures = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase()

    return FEATURE_UNITS.filter((feature) => {
      if (segmentFilter !== "all" && feature.segment !== segmentFilter) {
        return false
      }

      if (
        normalizedQuery.length > 0 &&
        !getFeatureSearchBlob(feature).includes(normalizedQuery)
      ) {
        return false
      }

      if (
        selectedStatus.length > 0 &&
        !selectedStatus.includes(feature.status)
      ) {
        return false
      }

      return true
    })
  }, [searchQuery, segmentFilter, selectedStatus])

  const groupedRows = useMemo(
    () => buildAdoptionRows(filteredFeatures),
    [filteredFeatures]
  )

  const allGroupsExpanded =
    groupedRows.length > 0 &&
    groupedRows.every((row) => isExpanded(expandedRows, row.id))

  const activeFilterCount = selectedStatus.length
  const totalEvents = sumEvents(filteredFeatures)
  const portfolioMomentum = weightedMomentum(filteredFeatures)
  const atRiskEvents = sumEvents(
    filteredFeatures.filter((feature) => feature.status === "At Risk")
  )

  const columnVisibility = useMemo<ColumnVisibilityState>(
    () => ({
      owner: visibleColumns.owner,
      cohort: visibleColumns.cohort,
      status: visibleColumns.status,
      momentum: visibleColumns.momentum,
      active: visibleColumns.active,
    }),
    [visibleColumns]
  )

  const handleStatusToggle = useCallback(
    (status: AdoptionStatus, checked: boolean) => {
      setSelectedStatus((current) => {
        if (checked) {
          return current.includes(status) ? current : [...current, status]
        }

        return current.filter((item) => item !== status)
      })
    },
    []
  )

  const handleToggleGroups = useCallback(() => {
    setExpandedRows(allGroupsExpanded ? {} : getExpandedAreaState(groupedRows))
  }, [allGroupsExpanded, groupedRows])

  const handleFeatureAction = useCallback(
    (action: FeatureAction, feature: FeatureUnit) => {
      if (action === "open") {
        onToast(
          "Feature opened",
          `${feature.name} shows ${feature.momentum}% momentum in ${SEGMENT_LABELS[feature.segment]}.`
        )
        return
      }

      if (action === "copy") {
        if (typeof navigator !== "undefined" && navigator.clipboard) {
          void navigator.clipboard.writeText(feature.code)
        }

        onToast("Feature ID copied", `${feature.code} is on your clipboard.`)
        return
      }

      onToast(
        "Opened in explorer",
        `${feature.eventName} events for ${feature.name} are ready to inspect.`
      )
    },
    [onToast]
  )

  const columns = useMemo(
    () =>
      createAdoptionColumns({
        onAction: handleFeatureAction,
      }),
    [handleFeatureAction]
  )

  const table = useTable({
    features: dataGridFeatures,
    // No pagination row model on v8, so every row rendered. The shared
    // bundle registers one, and manualPagination is v9's way to say the
    // data is already the page - it keeps the pagination APIs while
    // leaving the rows unsliced.
    manualPagination: true,
    data: groupedRows,
    columns,
    getRowId: (row) => row.id,
    getSubRows: (row) =>
      row.kind === "area"
        ? (row.subRows as AdoptionRow[] | undefined)
        : undefined,
    getRowCanExpand: (row) =>
      row.original.kind === "area" && Boolean(row.original.subRows?.length),
    state: {
      columnVisibility,
      expanded: expandedRows,
    },
    onExpandedChange: setExpandedRows,
  })

  function toggleColumn(key: AdoptionColumnKey, checked: boolean) {
    setVisibleColumns((current) => ({
      ...current,
      [key]: checked,
    }))
  }

  function clearFilters() {
    setSearchQuery("")
    setSelectedStatus([])
    onSegmentFilterChange("all")
  }

  // Grand-total footer: one cell per visible column so it tracks column toggles.
  const footerContent =
    filteredFeatures.length > 0 ? (
      <DataGridTableFootRow>
        {table.getVisibleLeafColumns().map((column) => {
          if (column.id === "feature") {
            return (
              <DataGridTableFootRowCell key={column.id}>
                <div className="flex min-w-0 items-center gap-2">
                  <span className="text-foreground text-sm font-semibold">
                    All Areas
                  </span>
                  <Badge variant="outline" className="tabular-nums">
                    {filteredFeatures.length}
                  </Badge>
                </div>
              </DataGridTableFootRowCell>
            )
          }

          if (column.id === "events") {
            return (
              <DataGridTableFootRowCell key={column.id} className="text-right!">
                <span className="text-foreground text-sm font-semibold tabular-nums">
                  {formatEventCount(totalEvents)}
                </span>
              </DataGridTableFootRowCell>
            )
          }

          if (column.id === "momentum") {
            return (
              <DataGridTableFootRowCell key={column.id} className="text-right!">
                <div className="flex w-full items-center justify-end">
                  <MomentumValue value={portfolioMomentum} />
                </div>
              </DataGridTableFootRowCell>
            )
          }

          return <DataGridTableFootRowCell key={column.id} />
        })}
      </DataGridTableFootRow>
    ) : undefined

  return (
    <DataGrid
      table={table}
      recordCount={filteredFeatures.length}
      emptyMessage="No features match this view."
      tableLayout={{
        dense: tableDensity === "compact",
        rowBorder: true,
        footerBackground: true,
        columnsVisibility: false,
        columnsResizable: false,
        columnsMovable: false,
        width: "fixed",
      }}
      tableClassNames={{
        bodyRow:
          "group/adoption-row [&>td]:h-11 [&:has([data-adoption-row=area])>td]:h-11",
        edgeCell: "first:ps-3 last:pe-3 lg:first:ps-4 lg:last:pe-4",
      }}
    >
      <Frame>
        {/* Header */}
        <FrameHeader className="flex-col items-start gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <FrameTitle>Adoption By Area</FrameTitle>
            <FrameDescription>
              Weekly momentum across product areas.
            </FrameDescription>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <AdoptionMetric
              label="Total Events"
              value={formatEventCount(totalEvents)}
              variant="outline"
            />
            <AdoptionMetric
              label="Avg Momentum"
              value={`${portfolioMomentum}%`}
              variant={
                portfolioMomentum >= 100 ? "success-light" : "warning-light"
              }
            />
            <AdoptionMetric
              label="At-Risk Events"
              value={formatEventCount(atRiskEvents)}
              variant={atRiskEvents > 0 ? "destructive-light" : "secondary"}
            />
            <Button
              type="button"
              variant="outline"
              onClick={onExportReport}
              disabled={exporting}
            >
              <DownloadIcon data-icon="inline-start" aria-hidden="true" />
              {exporting ? "Exporting" : "Export"}
            </Button>
          </div>
        </FrameHeader>

        <FramePanel className="bg-card p-0! shadow-none!">
          {/* Toolbar */}
          <div className="flex flex-col gap-3 border-b px-3 py-3 lg:flex-row lg:items-center lg:justify-between lg:px-4">
            <InputGroup className="w-full min-w-0 lg:max-w-xs">
              <InputGroupAddon align="inline-start">
                <SearchIcon className="text-muted-foreground size-4" aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search features..."
                aria-label="Search features"
              />
              {searchQuery.length > 0 ? (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery("")}
                  >
                    <XIcon className="size-4" aria-hidden="true" />
                  </InputGroupButton>
                </InputGroupAddon>
              ) : null}
            </InputGroup>

            <div className="flex min-w-0 flex-wrap items-center gap-1.5 lg:justify-end">
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger
                  render={
                    <Button type="button" variant="outline">
                      <ActivityIcon data-icon="inline-start" aria-hidden="true" />
                      Status
                      {activeFilterCount > 0 ? (
                        <Badge variant="secondary">{activeFilterCount}</Badge>
                      ) : null}
                    </Button>
                  }
                />
                <DropdownMenuContent align="end" className="min-w-48">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Feature status</DropdownMenuLabel>
                    {ADOPTION_STATUS_OPTIONS.map((status) => (
                      <DropdownMenuCheckboxItem
                        key={status}
                        checked={selectedStatus.includes(status)}
                        closeOnClick={false}
                        onCheckedChange={(checked) =>
                          handleStatusToggle(status, checked === true)
                        }
                      >
                        {status}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuGroup>
                  {activeFilterCount > 0 ? (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        closeOnClick={false}
                        onClick={() => setSelectedStatus([])}
                      >
                        Reset status
                      </DropdownMenuItem>
                    </>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>

              <Popover>
                <PopoverTrigger
                  render={
                    <Button type="button" variant="outline">
                      <Settings2Icon data-icon="inline-start" aria-hidden="true" />
                      Display
                    </Button>
                  }
                />
                <PopoverContent align="end" className="w-[300px] p-0">
                  <FieldGroup className="gap-3 px-3.5 py-3">
                    <div className="flex flex-col gap-2">
                      <div className="text-muted-foreground text-xs font-medium">
                        Table
                      </div>
                      <Field
                        orientation="horizontal"
                        className="min-h-9 items-center justify-between gap-3"
                      >
                        <FieldLabel className="text-sm font-normal">
                          Density
                        </FieldLabel>
                        <Select
                          value={tableDensity}
                          onValueChange={(value) =>
                            setTableDensity(value as TableDensity)
                          }
                        >
                          <SelectTrigger
                            size="sm"
                            className="w-[132px] shrink-0"
                          >
                            <SelectValue>
                              {
                                TABLE_DENSITY_OPTIONS.find(
                                  (option) => option.value === tableDensity
                                )?.label
                              }
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent align="end">
                            <SelectGroup>
                              {TABLE_DENSITY_OPTIONS.map((option) => (
                                <SelectItem
                                  key={option.value}
                                  value={option.value}
                                >
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                    </div>

                    <FieldSeparator className="-mx-3.5" />

                    <div className="flex flex-col gap-2">
                      <div className="text-muted-foreground text-xs font-medium">
                        Display properties
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {DISPLAY_COLUMN_OPTIONS.map((option) => {
                          const active = visibleColumns[option.key]

                          return (
                            <Button
                              key={option.key}
                              type="button"
                              size="sm"
                              variant={active ? "secondary" : "outline"}
                              className={cn(
                                "rounded-full",
                                active && "border-foreground/10"
                              )}
                              aria-pressed={active}
                              onClick={() => toggleColumn(option.key, !active)}
                            >
                              {active ? (
                                <CheckIcon className="size-4" aria-hidden="true" />
                              ) : null}
                              {option.label}
                            </Button>
                          )
                        })}
                      </div>
                    </div>
                  </FieldGroup>
                </PopoverContent>
              </Popover>

              <Button
                type="button"
                variant="outline"
                onClick={handleToggleGroups}
              >
                {allGroupsExpanded ? "Collapse all" : "Expand all"}
              </Button>

              {searchQuery.length > 0 ||
              selectedStatus.length > 0 ||
              segmentFilter !== "all" ? (
                <Button type="button" variant="ghost" onClick={clearFilters}>
                  Clear
                </Button>
              ) : null}
            </div>
          </div>

          {/* Grouped grid */}
          <DataGridContainer>
            <DataGridScrollArea>
              <DataGridTable footerContent={footerContent} />
            </DataGridScrollArea>
          </DataGridContainer>
        </FramePanel>
      </Frame>
    </DataGrid>
  )
}