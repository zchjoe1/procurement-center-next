"use client"

import { useCallback, useMemo, useState } from "react"
import { Badge } from "@/components/reui/badge"
import {
  DataGrid,
  dataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import {
  DataGridTable,
  DataGridTableHeader,
} from "@/components/reui/data-grid/data-grid-table"
import {
  useTable,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table"
import { toast } from "sonner"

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
import { IconPlaceholder } from "@/components/blocks/solution-inventory-2/icon-placeholder"

import { createDealGridColumns, type DealRowAction } from "./columns"
import {
  DEAL_RECORDS,
  DEAL_STATUS_OPTIONS,
  type DealRecord,
  type DealStatus,
} from "./data"
import { SupplierSheet } from "./supplier-sheet"
import type { SupplierRecord } from "@/lib/supplier-data"

type DealSort = "name" | "dateStart" | "progress" | "status"

const sortLabels: Record<DealSort, string> = {
  name: "供应商",
  dateStart: "联系方式",
  progress: "定点",
  status: "定点状态",
}

const EMPTY_DEAL_MESSAGE = "没有符合筛选条件的供应商。"

function buildSorting(sortBy: DealSort): SortingState {
  return [{ id: sortBy, desc: sortBy === "progress" }]
}

function getDealSearchBlob(deal: DealRecord) {
  return [
    deal.name,
    deal.id,
    deal.kind,
    deal.domain,
    deal.owner.name,
    deal.owner.role,
    deal.health,
    deal.status,
    deal.dateRange,
  ]
    .join(" ")
    .toLowerCase()
}

export function DealsDataGridView({
  initialDeals,
  profiles,
}: {
  initialDeals?: DealRecord[]
  profiles?: Record<string, SupplierRecord>
}) {
  const [deals, setDeals] = useState<DealRecord[]>(
    initialDeals ?? DEAL_RECORDS
  )
  const [openDealId, setOpenDealId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedStatuses, setSelectedStatuses] = useState<DealStatus[]>([])
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  })
  const [sortBy, setSortBy] = useState<DealSort>("progress")
  const [sorting, setSorting] = useState<SortingState>(() =>
    buildSorting("progress")
  )

  const filteredDeals = useMemo(() => {
    const normalizedSearchQuery = searchQuery.trim().toLowerCase()

    return deals.filter((deal) => {
      const matchesSearch =
        normalizedSearchQuery.length === 0 ||
        getDealSearchBlob(deal).includes(normalizedSearchQuery)
      const matchesStatus =
        selectedStatuses.length === 0 || selectedStatuses.includes(deal.status)

      return matchesSearch && matchesStatus
    })
  }, [deals, searchQuery, selectedStatuses])

  const activeFilterCount = selectedStatuses.length

  const resetPagination = useCallback(() => {
    setPagination((current) => ({
      ...current,
      pageIndex: 0,
    }))
  }, [])

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchQuery(value)
      resetPagination()
    },
    [resetPagination]
  )

  const handleStatusToggle = useCallback(
    (status: DealStatus, checked: boolean) => {
      setSelectedStatuses((current) => {
        if (checked) {
          return current.includes(status) ? current : [...current, status]
        }

        return current.filter((item) => item !== status)
      })
      resetPagination()
    },
    [resetPagination]
  )

  const handleSortChange = useCallback(
    (value: string) => {
      const nextSort = value as DealSort
      setSortBy(nextSort)
      setSorting(buildSorting(nextSort))
      resetPagination()
    },
    [resetPagination]
  )

  const handleDealAction = useCallback(
    (action: DealRowAction, deal: DealRecord) => {
      if (action === "favorite") {
        setDeals((current) =>
          current.map((item) =>
            item.id === deal.id
              ? {
                  ...item,
                  favorite: !item.favorite,
                }
              : item
          )
        )
        toast.success(deal.favorite ? "Removed favorite" : "Deal starred", {
          description: deal.name,
          icon: (
            <IconPlaceholder
              lucide="CircleCheckIcon"
              tabler="IconCircleCheck"
              hugeicons="CheckmarkCircle02Icon"
              phosphor="CheckCircleIcon"
              remixicon="RiCheckboxCircleLine"
              className="size-4"
              aria-hidden="true"
            />
          ),
        })
        return
      }

      if (action === "open") {
        setOpenDealId(deal.id)
        return
      }

      toast.message(action === "duplicate" ? "复制供应商" : "归档供应商", {
        description: `Connect this action to your ${deal.name} flow.`,
      })
    },
    []
  )

  const handleAddDeal = () => {
    toast.success("Add deal", {
      description: "打开新增供应商对话框。",
      icon: (
        <IconPlaceholder
          lucide="CircleCheckIcon"
          tabler="IconCircleCheck"
          hugeicons="CheckmarkCircle02Icon"
          phosphor="CheckCircleIcon"
          remixicon="RiCheckboxCircleLine"
          className="size-4"
          aria-hidden="true"
        />
      ),
    })
  }

  const columns = useMemo(
    () => createDealGridColumns({ onAction: handleDealAction }),
    [handleDealAction]
  )

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useTable({
    features: dataGridFeatures,
    data: filteredDeals,
    columns,
    pageCount: Math.ceil(filteredDeals.length / pagination.pageSize),
    state: {
      pagination,
      sorting,
    },
    onPaginationChange: setPagination,
    onSortingChange: setSorting,
    getRowId: (row) => row.id,
  })

  const openProfile = openDealId
    ? (profiles?.[openDealId] ?? null)
    : null

  return (
    <>
    <DataGrid
      table={table}
      recordCount={filteredDeals.length}
      emptyMessage={EMPTY_DEAL_MESSAGE}
      onRowClick={(deal) => setOpenDealId(deal.id)}
      tableLayout={{
        dense: true,
        rowBorder: true,
        headerSticky: false,
        columnsVisibility: false,
        columnsResizable: false,
        columnsMovable: false,
        width: "fixed",
      }}
      tableClassNames={{
        bodyRow: "group/deal-row [&>td]:h-16",
      }}
    >
      <div className="flex w-full max-w-6xl flex-col">
        <div className="flex flex-col gap-3 border-b px-0 py-3 lg:min-h-14 lg:flex-row lg:items-center lg:gap-4 lg:py-0">
          <div className="flex min-w-0 items-center gap-2">
            <IconPlaceholder
              lucide="FlagIcon"
              tabler="IconFlag"
              hugeicons="Flag03Icon"
              phosphor="FlagIcon"
              remixicon="RiFlagLine"
              className="size-3.5 shrink-0 fill-amber-400 text-amber-400"
              aria-hidden="true"
            />
            <span className="text-muted-foreground truncate text-sm">供应商管理</span>
            <IconPlaceholder
              lucide="ChevronRightIcon"
              tabler="IconChevronRight"
              hugeicons="ArrowRight01Icon"
              phosphor="CaretRightIcon"
              remixicon="RiArrowRightSLine"
              className="text-muted-foreground size-3.5 shrink-0"
              aria-hidden="true"
            />
            <IconPlaceholder
              lucide="PackageIcon"
              tabler="IconPackage"
              hugeicons="PackageIcon"
              phosphor="PackageIcon"
              remixicon="RiBox3Line"
              className="text-muted-foreground size-4 shrink-0"
              aria-hidden="true"
            />
            <h2 className="text-foreground truncate text-sm font-medium">
              供应商
            </h2>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2 lg:ml-auto lg:flex-nowrap">
            <InputGroup className="w-full min-w-40 sm:w-48">
              <InputGroupAddon align="inline-start">
                <IconPlaceholder
                  lucide="SearchIcon"
                  tabler="IconSearch"
                  hugeicons="Search01Icon"
                  phosphor="MagnifyingGlassIcon"
                  remixicon="RiSearchLine"
                  className="text-muted-foreground size-4"
                  aria-hidden="true"
                />
              </InputGroupAddon>
              <InputGroupInput
                value={searchQuery}
                onChange={(event) => handleSearchChange(event.target.value)}
                placeholder="搜索供应商..."
                aria-label="搜索供应商"
              />
              {searchQuery.length > 0 ? (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label="Clear search"
                    onClick={() => handleSearchChange("")}
                  >
                    <IconPlaceholder
                      lucide="XIcon"
                      tabler="IconX"
                      hugeicons="Cancel01Icon"
                      phosphor="XIcon"
                      remixicon="RiCloseLine"
                      className="size-4"
                      aria-hidden="true"
                    />
                  </InputGroupButton>
                </InputGroupAddon>
              ) : null}
            </InputGroup>

            <DropdownMenu modal={false}>
              <DropdownMenuTrigger
                render={
                  <Button type="button" variant="outline">
                    <IconPlaceholder
                      lucide="ArrowUpDownIcon"
                      tabler="IconArrowsUpDown"
                      hugeicons="ArrowDataTransferVerticalIcon"
                      phosphor="ArrowsDownUpIcon"
                      remixicon="RiArrowUpDownLine"
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    {sortLabels[sortBy]}
                    <IconPlaceholder
                      lucide="ChevronDownIcon"
                      tabler="IconChevronDown"
                      hugeicons="ArrowDown01Icon"
                      phosphor="CaretDownIcon"
                      remixicon="RiArrowDownSLine"
                      data-icon="inline-end"
                      aria-hidden="true"
                    />
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="min-w-44">
                <DropdownMenuGroup>
                  {(["name", "dateStart", "progress", "status"] as const).map(
                    (value) => (
                      <DropdownMenuItem
                        key={value}
                        onClick={() => handleSortChange(value)}
                      >
                        {sortLabels[value]}
                      </DropdownMenuItem>
                    )
                  )}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu modal={false}>
              <DropdownMenuTrigger
                render={
                  <Button type="button" variant="outline">
                    <IconPlaceholder
                      lucide="FilterIcon"
                      tabler="IconFilter"
                      hugeicons="FilterIcon"
                      phosphor="FunnelIcon"
                      remixicon="RiFilterLine"
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    筛选
                    {activeFilterCount > 0 ? (
                      <Badge variant="outline" radius="full">
                        {activeFilterCount}
                      </Badge>
                    ) : null}
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="min-w-48">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Stage</DropdownMenuLabel>
                  {DEAL_STATUS_OPTIONS.map((status) => (
                    <DropdownMenuCheckboxItem
                      key={status}
                      checked={selectedStatuses.includes(status)}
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
                      onClick={() => {
                        setSelectedStatuses([])
                        resetPagination()
                      }}
                    >
                      Reset filters
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button type="button" onClick={handleAddDeal}>
              新增供应商
            </Button>
          </div>
        </div>

        {filteredDeals.length > 0 ? (
          <DataGridScrollArea>
            <DataGridTable />
          </DataGridScrollArea>
        ) : (
          <>
            <DataGridScrollArea>
              <DataGridTableHeader />
            </DataGridScrollArea>
            <div className="text-muted-foreground flex min-h-48 w-full items-center justify-center px-4 text-center text-sm">
              {EMPTY_DEAL_MESSAGE}
            </div>
          </>
        )}

        <div className="border-t px-0 py-3">
          {filteredDeals.length > 0 ? (
            <DataGridPagination
              sizes={[10, 15, 20]}
              info="{from} - {to} / 共 {count} 家"
              className="py-0"
            />
          ) : (
            <p className="text-muted-foreground text-center text-sm">0 家供应商</p>
          )}
        </div>
      </div>
    </DataGrid>
    <SupplierSheet
      supplier={openProfile}
      open={openDealId !== null}
      onOpenChange={(open) => {
        if (!open) setOpenDealId(null)
      }}
    />
    </>
  )
}