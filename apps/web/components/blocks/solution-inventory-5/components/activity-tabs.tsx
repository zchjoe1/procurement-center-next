"use client"

import { useMemo, useState } from "react"
import { Badge } from "@/components/reui/badge"
import {
  DataGrid,
  dataGridFeatures,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { Rating } from "@/components/reui/rating"
import {
  useTable,
  type ColumnDef,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  products,
  STATUS_LABEL,
  type ProductRow,
  type StockStatus,
} from "./data"
import { MoreHorizontalIcon, EyeIcon, SlidersHorizontalIcon, PackageIcon, ArchiveIcon, DownloadIcon } from "lucide-react"

type StockTab = "all" | StockStatus

const stockCount = (status: StockStatus) =>
  products.filter((p) => p.status === status).length

const TABS: { value: StockTab; label: string; count: number }[] = [
  { value: "all", label: "全部物料", count: products.length },
  { value: "in_stock", label: "已入库", count: stockCount("in_stock") },
  { value: "low_stock", label: "待补货", count: stockCount("low_stock") },
  {
    value: "out_of_stock",
    label: "已缺货",
    count: stockCount("out_of_stock"),
  },
]

const TAB_DESCRIPTIONS: Record<StockTab, string> = {
  all: "每一笔采购的可追溯记录",
  in_stock: "库存高于补货点",
  low_stock: "低于补货点，尽快补货",
  out_of_stock: "库存耗尽，需立即处理",
}

const STATUS_VARIANT: Record<
  StockStatus,
  "success-light" | "warning-light" | "destructive-light"
> = {
  in_stock: "success-light",
  low_stock: "warning-light",
  out_of_stock: "destructive-light",
}

const categoryBadgeClass: Record<string, string> = {
  钢材: "bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300",
  炉料:
    "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300",
  合金:
    "bg-violet-100 text-violet-800 dark:bg-violet-950/50 dark:text-violet-300",
  辅料: "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
  焊材:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
  有色: "bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300",
}

// ─────────────────────────────────────────────────────────────────────────
// Cells, adapted from data-grid-10 CourseCell / TagsCell / RatingCell
// ─────────────────────────────────────────────────────────────────────────

function ProductCell({ product }: { product: ProductRow }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="bg-muted relative shrink-0 overflow-hidden rounded-lg">
        <img
          src={product.thumbnail}
          alt=""
          aria-hidden="true"
          className="h-[42px] w-[42px] object-cover"
          loading="lazy"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-foreground hover:text-primary cursor-pointer truncate text-sm font-medium">
          {product.name}
        </span>
        <span className="text-muted-foreground inline-flex min-w-0 items-center gap-1.5 truncate text-xs">
          <span className="font-mono">{product.sku}</span>
          <span
            className="bg-muted-foreground/40 size-1 shrink-0 rounded-full"
            aria-hidden="true"
          />
          <span className="truncate">{product.vendor}</span>
        </span>
      </div>
    </div>
  )
}

function CategoryBadgeCell({ category }: { category: string }) {
  const classes =
    categoryBadgeClass[category] ??
    "bg-muted text-muted-foreground dark:bg-muted/70"
  return (
    <Badge variant="secondary" className={cn("border-0", classes)}>
      {category}
    </Badge>
  )
}

function PriceCell({ product }: { product: ProductRow }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="text-foreground text-sm font-medium tabular-nums">
        ¥{product.retailPrice}
      </span>
      <span className="text-muted-foreground text-xs tabular-nums">
        成本 ¥{product.unitPrice}
      </span>
    </div>
  )
}

function StockCell({ product }: { product: ProductRow }) {
  const tone =
    product.status === "out_of_stock"
      ? "text-destructive-foreground font-semibold"
      : product.status === "low_stock"
        ? "text-warning-foreground font-semibold"
        : "text-foreground font-medium"
  return (
    <div className="flex min-w-0 flex-col">
      <span className={cn("text-sm tabular-nums", tone)}>{product.onHand}</span>
      <span className="text-muted-foreground text-xs tabular-nums">
        补货点 {product.reorderPoint}
      </span>
    </div>
  )
}

function RatingCell({ product }: { product: ProductRow }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Rating rating={product.rating} size="sm" className="gap-0.5" />
      <span className="text-muted-foreground text-xs tabular-nums">
        ({product.reviewCount})
      </span>
    </div>
  )
}

function ProductActionsCell({ product }: { product: ProductRow }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Open actions for ${product.name}`}
          />
        }
      >
        <MoreHorizontalIcon className="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuItem>
            <EyeIcon className="size-4" aria-hidden="true" />
            查看物料
          </DropdownMenuItem>
          <DropdownMenuItem>
            <SlidersHorizontalIcon className="size-4" aria-hidden="true" />
            调整库存
          </DropdownMenuItem>
          <DropdownMenuItem>
            <PackageIcon className="size-4" aria-hidden="true" />
            补货
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive focus:text-destructive">
            <ArchiveIcon className="size-4" aria-hidden="true" />
            归档
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// ─────────────────────────────────────────────────────────────────────────
// Column definitions, Products uses the data-grid-10 column factory pattern
// ─────────────────────────────────────────────────────────────────────────

const productColumns: ColumnDef<DataGridFeatures, ProductRow>[] = [
  {
    accessorFn: (row) => row.name,
    id: "product",
    header: ({ column }) => (
      <DataGridColumnHeader title="物料" column={column} />
    ),
    cell: ({ row }) => <ProductCell product={row.original} />,
    enableSorting: true,
    enableHiding: false,
    minSize: 280,
    meta: {
      autoSize: true,
      headerClassName: "ps-(--frame-panel-px)",
      cellClassName: "ps-(--frame-panel-px)",
    },
  },
  {
    accessorFn: (row) => row.category,
    id: "category",
    header: ({ column }) => (
      <DataGridColumnHeader title="品类" column={column} />
    ),
    cell: ({ row }) => <CategoryBadgeCell category={row.original.category} />,
    size: 140,
    enableSorting: true,
  },
  {
    accessorFn: (row) => row.retailPrice,
    id: "price",
    header: ({ column }) => (
      <DataGridColumnHeader title="单价" column={column} />
    ),
    cell: ({ row }) => <PriceCell product={row.original} />,
    size: 110,
    enableSorting: true,
  },
  {
    accessorFn: (row) => row.onHand,
    id: "stock",
    header: ({ column }) => (
      <DataGridColumnHeader title="现存量" column={column} />
    ),
    cell: ({ row }) => <StockCell product={row.original} />,
    size: 120,
    enableSorting: true,
  },
  {
    accessorFn: (row) => row.status,
    id: "status",
    header: ({ column }) => (
      <DataGridColumnHeader title="状态" column={column} />
    ),
    cell: ({ row }) => (
      <Badge variant={STATUS_VARIANT[row.original.status]}>
        {STATUS_LABEL[row.original.status]}
      </Badge>
    ),
    size: 130,
    enableSorting: true,
  },
  {
    accessorFn: (row) => row.rating,
    id: "rating",
    header: ({ column }) => (
      <DataGridColumnHeader title="评级" column={column} />
    ),
    cell: ({ row }) => <RatingCell product={row.original} />,
    size: 160,
    enableSorting: true,
  },
  {
    id: "actions",
    header: () => null,
    cell: ({ row }) => <ProductActionsCell product={row.original} />,
    size: 50,
    enableSorting: false,
    enableResizing: false,
    meta: {
      headerClassName: "pr-(--frame-panel-px)",
      cellClassName: "pr-(--frame-panel-px)",
    },
  },
]

// ─────────────────────────────────────────────────────────────────────────
// Per-tab DataGrid, filters products by stock status
// ─────────────────────────────────────────────────────────────────────────

function StocksGrid({ tab }: { tab: StockTab }) {
  const [sorting, setSorting] = useState<SortingState>([])
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 5,
  })
  const data = useMemo(
    () => (tab === "all" ? products : products.filter((p) => p.status === tab)),
    [tab]
  )
  const table = useTable({
    features: dataGridFeatures,
    data,
    columns: productColumns,
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
  })

  return (
    <DataGrid
      table={table}
      recordCount={data.length}
      tableLayout={{ headerSticky: false, dense: false }}
      i18n={{
        labels: {
          rowsPerPage: "每页行数",
          paginationInfo: ({ from, to, count }) => `${from} - ${to} / ${count}`,
          columnsMenu: "列",
          filterClear: "清除筛选",
          filterNoResults: "无匹配结果",
          empty: "暂无数据",
        },
      }}
    >
      <DataGridScrollArea>
        <DataGridTable />
      </DataGridScrollArea>
      <Separator />
      <FrameFooter>
        <DataGridPagination />
      </FrameFooter>
    </DataGrid>
  )
}

// ─────────────────────────────────────────────────────────────────────────
// Main tabbed surface
// ─────────────────────────────────────────────────────────────────────────

export function ActivityTabs() {
  const [activeTab, setActiveTab] = useState<StockTab>("all")

  return (
    <Frame dense className="w-full">
      <FrameHeader className="flex-row items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <FrameTitle className="text-base font-semibold tracking-tight capitalize">
            采购明细
          </FrameTitle>
          <FrameDescription className="text-xs text-pretty">
            {TAB_DESCRIPTIONS[activeTab]}
          </FrameDescription>
        </div>
        <Button variant="outline" size="sm" className="shrink-0">
          <DownloadIcon data-icon="inline-start" className="size-4" aria-hidden="true" />
          导出
        </Button>
      </FrameHeader>

      <FramePanel className="p-0 shadow-none!">
        <div className="px-(--frame-panel-header-px) pt-(--frame-panel-header-py)">
          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(value as StockTab)}
          >
            <TabsList variant="line" className="gap-5">
              {TABS.map((tab) => (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  className="gap-2 px-0 pb-3 text-sm"
                >
                  <span>{tab.label}</span>
                  <Badge
                    variant={tab.value === activeTab ? "default" : "secondary"}
                    size="xs"
                    radius="full"
                    className="tabular-nums"
                  >
                    {tab.count}
                  </Badge>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        <Separator />

        <StocksGrid tab={activeTab} />
      </FramePanel>
    </Frame>
  )
}