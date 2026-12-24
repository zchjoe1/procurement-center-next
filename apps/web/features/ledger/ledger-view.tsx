"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import {
  useTable,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table"
import { DownloadIcon, FileText, RefreshCwIcon, SearchIcon } from "lucide-react"
import { toast } from "sonner"

import {
  DataGrid,
  dataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { Filters } from "@/components/reui/filters/filters"
import {
  createFilterQuery,
  createFilterRule,
  flattenFilterConditions,
} from "@/components/reui/filters/filters-query"
import type { FilterField, FilterQuery } from "@/components/reui/filters/filters-types"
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
import { IconTile } from "@/components/reui/icon-tile"
import { Button, buttonVariants } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useIsMobile } from "@/hooks/use-mobile"

import type {
  ContractRow,
  InvoiceRow,
  LedgerInitial,
  LedgerPage,
  LedgerSummary,
} from "@/lib/ledger-data"
import {
  LedgerAttachmentsDialog,
  type AttachmentTarget,
} from "./ledger-attachments-dialog"
import { createContractColumns, createInvoiceColumns } from "./ledger-columns"
import { MobileLedgerCards } from "./mobile-ledger-cards"
import { LedgerStats } from "./ledger-stats"
import { LedgerHealthBar } from "./ledger-health-bar"

type Tab = "contract" | "invoice"

// 每页 25 条：老版是 30，25 条在 1080 高的屏上签到头、并能看到分页。
const PAGE_SIZE = 25

// iPad mini 竖屏（视口 744）内容区约 696，8 列放不下会横向滚动。
// 窄屏收起三个次要列，核心五列（日期/往来单位/单号或名称/金额/状态）完整可见；
// 归档列在窄屏也藏掉（加回来 6 列 836px 会横滑）⇒ 窄屏点任意一行打开附件弹窗。
const NARROW_QUERY = "(max-width: 799px)"
const NARROW_HIDDEN: Record<"contract" | "invoice", string[]> = {
  contract: ["payProtocol", "buyMethod", "archive"],
  invoice: ["bizName", "buyMethod", "archive"],
}
function subscribeNarrow(onChange: () => void) {
  const query = window.matchMedia(NARROW_QUERY)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}
function useIsNarrow() {
  return useSyncExternalStore(
    subscribeNarrow,
    () => window.matchMedia(NARROW_QUERY).matches,
    () => false
  )
}

/** 同步时间展示：今天只显 HH:mm，其它日期带 MM-DD。 */
function formatSyncTime(value: string): string {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ""
  const pad = (n: number) => String(n).padStart(2, "0")
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const now = new Date()
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  return sameDay ? `今天 ${hm}` : `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${hm}`
}

/** 列 id → 后端排序白名单 key（后端只认这几个，其余一律回默认排序）。 */
const SORT_KEY: Record<string, Record<string, string>> = {
  contract: {
    makedate: "makedate",
    vendorName: "vendor",
    name: "name",
    amount: "amount",
    status: "status",
  },
  invoice: {
    billdate: "billdate",
    supplierName: "supplier",
    billcode: "billcode",
    amount: "amount",
    status: "status",
  },
}

const CONTRACT_STATUS_OPTIONS = [
  { value: "1", label: "生效" },
  { value: "2", label: "审批中" },
  { value: "3", label: "审批通过" },
  { value: "0", label: "自由" },
]
const INVOICE_STATUS_OPTIONS = [
  { value: "3", label: "审批通过" },
  { value: "2", label: "正在审批" },
  { value: "0", label: "自由" },
]

type AnyRow = ContractRow | InvoiceRow

type ListState<T> = LedgerPage<T>

/**
 * 台账页（合同 / 发票两本账）。
 *
 * 版式取自 ReUI `data-grid-filtering-1`（Billing Transactions）：筛选条件一变就
 * 重新取数、底部标准分页。数据全在新库里（合同 8,138 / 发票 20,646），走服务端
 * 分页 —— 单月 70~190 条，所以每页 50 条足够，不需要无限滚动。
 *
 * ⛔ 口径两条（老版踩过坑）：
 *   ① 搜索是「在整本台账里找这单」，不与期间叠加 —— 有关键词时请求不带 month，
 *      期间下拉同时禁用（否则点了月份数据不动，就是静默失效）。
 *   ② 四卡与列表同口径：期间选了哪个月就统计哪个月，搜索态是全期间。
 */
export function LedgerView({
  initial,
  initialTab = "contract",
  initialQuery = "",
}: {
  initial: LedgerInitial
  /** 全局搜索深链带入的账本（合同 / 发票）。 */
  initialTab?: Tab
  /** 全局搜索深链带入的搜索词（?q=）。 */
  initialQuery?: string
}) {
  const [tab, setTab] = useState<Tab>(initialTab === "invoice" ? "invoice" : "contract")
  const [month, setMonth] = useState(initial.month)
  const [keyword, setKeyword] = useState(initialQuery)
  const [search, setSearch] = useState(initialQuery.trim())
  const [status, setStatus] = useState("")
  const [page, setPage] = useState(1)
  // 默认按业务日期倒序（合同=签订日、发票=开票日），与后端默认一致。
  const [sorting, setSorting] = useState<SortingState>([
    { id: "makedate", desc: true },
  ])

  const [summary, setSummary] = useState<LedgerSummary>(initial.summary)
  const [contractData, setContractData] = useState<ListState<ContractRow>>(
    initial.contracts
  )
  const [invoiceData, setInvoiceData] = useState<ListState<InvoiceRow>>({
    rows: [],
    total: 0,
    page: 1,
    pageSize: PAGE_SIZE,
    pages: 1,
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [attachTarget, setAttachTarget] = useState<AttachmentTarget | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [syncAt, setSyncAt] = useState("")

  const monthsDesc = useMemo(
    () => [...summary.months].reverse(),
    [summary.months]
  )

  // 搜索防抖：敲字时不要每键一次请求。
  useEffect(() => {
    const timer = setTimeout(() => setSearch(keyword.trim()), 300)
    return () => clearTimeout(timer)
  }, [keyword])

  const fetchingFor = search ? "" : month

  const load = useCallback(
    async (nextTab: Tab, nextPage: number) => {
      setLoading(true)
      setError("")
      try {
        const query = new URLSearchParams({
          page: String(nextPage),
          pageSize: String(PAGE_SIZE),
        })
        // 搜索态不带 month：跨整本台账找，不看当前选中的月份。
        if (fetchingFor) query.set("month", fetchingFor)
        if (search) query.set("q", search)
        if (status) query.set("status", status)
        const sortId = sorting[0]?.id ?? ""
        const sortKey = SORT_KEY[nextTab][sortId]
        if (sortKey) {
          query.set("sort", sortKey)
          query.set("dir", sorting[0]?.desc ? "desc" : "asc")
        }

        const listPath = nextTab === "contract" ? "contracts" : "invoices"
        const sumQuery = new URLSearchParams()
        if (fetchingFor) sumQuery.set("month", fetchingFor)
        if (status) sumQuery.set("status", status)

        const [listRes, sumRes] = await Promise.all([
          fetch(`/api/ledger/${listPath}?${query.toString()}`),
          fetch(`/api/ledger/summary?${sumQuery.toString()}`),
        ])
        if (!listRes.ok || !sumRes.ok) {
          throw new Error(`HTTP ${listRes.status}/${sumRes.status}`)
        }
        const list = (await listRes.json()) as LedgerPage<AnyRow>
        const sum = (await sumRes.json()) as LedgerSummary

        setSummary(sum)
        if (nextTab === "contract") {
          setContractData(list as LedgerPage<ContractRow>)
        } else {
          setInvoiceData(list as LedgerPage<InvoiceRow>)
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setLoading(false)
      }
    },
    [fetchingFor, search, status, sorting]
  )

  // 条件变化 → 回第一页重取；翻页 → 只换页码。
  const firstRun = useRef(true)
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false
      return
    }
    setPage(1)
    void load(tab, 1)
  }, [tab, fetchingFor, search, status, load])

  const handlePage = useCallback(
    (nextPage: number) => {
      if (nextPage === page) return
      setPage(nextPage)
      void load(tab, nextPage)
    },
    [page, tab, load]
  )

  const data = tab === "contract" ? contractData : invoiceData
  const narrow = useIsNarrow()
  // 手机（<640）单据明细改卡片：窄屏 5 列合计 676px 仍超内容宽且被裁，
  // iPad mini 竖屏 744 用窄屏表格（5 列 676px < 696px 可视宽）。
  const phone = useIsMobile(640)
  const columns = useMemo(() => {
    const all =
      tab === "contract"
        ? createContractColumns({
            onArchive: (row) =>
              setAttachTarget({ kind: "contract", billcode: row.billcode }),
          })
        : createInvoiceColumns({
            onArchive: (row) =>
              setAttachTarget({ kind: "invoice", billcode: row.billcode }),
          })
    if (!narrow) return all
    const hidden = new Set(NARROW_HIDDEN[tab])
    return all.filter((col) => !hidden.has(col.id ?? ""))
  }, [tab, narrow])

  const pagination: PaginationState = {
    pageIndex: page - 1,
    pageSize: PAGE_SIZE,
  }
  // pageCount 直接取查询结果：它已经是派生值，再存 state 并用 effect 同步
  // 只会多一轮渲染（react-hooks/set-state-in-effect）。
  const pageCount = data.pages

  const table = useTable({
    features: dataGridFeatures,
    data: data.rows as AnyRow[],
    columns: columns as never,
    getRowId: (row: AnyRow) => row.pk,
    manualPagination: true,
    manualSorting: true,
    pageCount,
    state: { pagination, sorting },
    onPaginationChange: () => {},
    onSortingChange: (updater: SortingState | ((old: SortingState) => SortingState)) => {
      setSorting((current) =>
        typeof updater === "function" ? updater(current) : updater
      )
    },
  } as never)

  const statusOptions =
    tab === "contract" ? CONTRACT_STATUS_OPTIONS : INVOICE_STATUS_OPTIONS
  const scopeLabel = search ? "全期间" : month || "全部期间"

  // 导出与当前筛选同口径（搜索态已把期间置空，fetchingFor 此时为 ""）。
  const exportQuery = new URLSearchParams({ kind: tab })
  if (fetchingFor) exportQuery.set("month", fetchingFor)
  if (search) exportQuery.set("q", search)
  if (status) exportQuery.set("status", status)
  const exportHref = `/api/ledger/export?${exportQuery.toString()}`

  // 首屏读一次上次同步时间（只读状态，不阻塞列表）。
  useEffect(() => {
    let alive = true
    fetch("/api/ledger/sync-status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { lastAt?: string } | null) => {
        if (alive && data?.lastAt) setSyncAt(data.lastAt)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const handleSync = useCallback(async () => {
    if (syncing) return
    setSyncing(true)
    try {
      const res = await fetch("/api/ledger/sync", { method: "POST" })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
      }
      if (!res.ok || !data.ok) {
        toast.error(data.error || "同步触发失败")
        return
      }
      // 轮询 sync-status 直到跑完（最多约 2 分钟）；完成后刷新列表与汇总。
      for (let i = 0; i < 80; i++) {
        await new Promise((resolve) => setTimeout(resolve, 1500))
        const status = (await fetch("/api/ledger/sync-status", {
          cache: "no-store",
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)) as {
          running?: boolean
          lastOk?: boolean
          lastAt?: string
          lastError?: string
        } | null
        if (!status) continue
        if (status.lastAt) setSyncAt(status.lastAt)
        if (status.running === false) {
          if (status.lastOk === false) {
            toast.error(`同步未全部成功：${status.lastError || "请稍后再试"}`)
          } else {
            toast.success("台账已同步")
          }
          await load(tab, page)
          break
        }
      }
    } catch {
      toast.error("网络异常，同步失败")
    } finally {
      setSyncing(false)
    }
  }, [syncing, load, tab, page])

  // 筛选走 ReUI filters（basic 条件栏）：期间与状态各是一颗 chip，
  // 值和原来两个 Select 完全一致，查询条件树直接回写到月份/状态两个 state。
  const filterFields = useMemo<FilterField[]>(
    () => [
      {
        id: "month",
        label: "会计期间",
        type: "select",
        options: monthsDesc.map((item) => ({ value: item, label: item })),
      },
      {
        id: "status",
        label: "状态",
        type: "select",
        options: statusOptions.map((option) => ({ value: option.value, label: option.label })),
      },
    ],
    [monthsDesc, statusOptions]
  )

  const filterQuery = useMemo<FilterQuery>(
    () =>
      createFilterQuery([
        ...(month
          ? [createFilterRule({ id: "month", path: ["month"], operator: "is", value: month })]
          : []),
        ...(status
          ? [createFilterRule({ id: "status", path: ["status"], operator: "is", value: status })]
          : []),
      ]),
    [month, status]
  )

  const handleFilterChange = useCallback((next: FilterQuery) => {
    const conditions = flattenFilterConditions(next)
    const nextMonth = conditions.find((condition) => condition.field === "month")?.values[0]
    const nextStatus = conditions.find((condition) => condition.field === "status")?.values[0]
    setMonth(typeof nextMonth === "string" ? nextMonth : "")
    setStatus(typeof nextStatus === "string" ? nextStatus : "")
    if (conditions.length === 0) {
      setKeyword("")
      setSearch("")
    }
  }, [])

  const emptyText = search
    ? `「${search}」在全部月份里都没有匹配，换个关键词或清空搜索回到按月查看。`
    : "当前筛选条件下没有数据，试试切换月份或清空筛选。"

  return (
    <div className="flex w-full flex-col items-start gap-4">
      <LedgerStats summary={summary} scopeLabel={scopeLabel} />

      <LedgerHealthBar summary={summary} />

      <DataGrid
        table={table}
        recordCount={data.total}
        onRowClick={
          narrow
            ? (row) =>
                setAttachTarget({
                  kind: tab,
                  billcode: (row as AnyRow).billcode,
                })
            : undefined
        }
        emptyMessage={emptyText}
        i18n={{
          labels: {
            rowsPerPage: "每页行数",
            paginationInfo: ({ from, to, count }) =>
              `${from} - ${to} / 共 ${count}`,
            previousPage: "上一页",
            nextPage: "下一页",
            goToPage: (p) => `第 ${p} 页`,
            paginationEllipsis: "…",
            empty: "暂无单据记录",
          },
        }}
        tableLayout={{ width: "auto" }}
      >
        <Frame className="w-full" dense spacing="sm">
          <FrameHeader className="flex-row items-center gap-2.5">
            <IconTile size="sm" aria-hidden="true">
              <FileText />
            </IconTile>
            <div className="flex min-w-0 flex-col gap-px">
              <FrameTitle>单据明细</FrameTitle>
              <FrameDescription className="flex flex-wrap items-center gap-1.5 text-xs">
                <span>{data.total.toLocaleString("zh-CN")} 条</span>
                <span
                  className="bg-input size-1 shrink-0 rounded-full"
                  aria-hidden="true"
                />
                <span>{scopeLabel}</span>
                {status ? (
                  <>
                    <span
                      className="bg-input size-1 shrink-0 rounded-full"
                      aria-hidden="true"
                    />
                    <span>
                      {statusOptions.find((o) => o.value === status)?.label}
                    </span>
                  </>
                ) : null}
                {loading ? (
                  <>
                    <span
                      className="bg-input size-1 shrink-0 rounded-full"
                      aria-hidden="true"
                    />
                    <span>读取中…</span>
                  </>
                ) : null}
              </FrameDescription>
            </div>
          </FrameHeader>

          <FramePanel className="p-0! shadow-none!">
            <div className="px-(--frame-panel-header-px) pt-(--frame-panel-header-py)">
              <Tabs
                value={tab}
                onValueChange={(value) => {
                  const next = value as Tab
                  setTab(next)
                  setStatus("")
                  setSorting([
                    { id: next === "contract" ? "makedate" : "billdate", desc: true },
                  ])
                }}
              >
                <TabsList variant="line" className="gap-5">
                  <TabsTrigger
                    value="contract"
                    className="gap-2 px-0 pt-0 pb-(--frame-panel-header-py) text-sm"
                  >
                    <span>合同</span>
                    <span className="bg-muted text-muted-foreground inline-flex min-w-5 items-center justify-center rounded-md px-1.5 py-0.5 text-xs tabular-nums">
                      {summary.contracts.n.toLocaleString("zh-CN")}
                    </span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="invoice"
                    className="gap-2 px-0 pt-0 pb-(--frame-panel-header-py) text-sm"
                  >
                    <span>发票</span>
                    <span className="bg-muted text-muted-foreground inline-flex min-w-5 items-center justify-center rounded-md px-1.5 py-0.5 text-xs tabular-nums">
                      {summary.invoices.n.toLocaleString("zh-CN")}
                    </span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <Separator />

            <div className="flex flex-wrap items-center gap-2 px-(--frame-panel-header-px) py-2.5">
              <InputGroup className="w-full sm:w-[280px]">
                <InputGroupAddon>
                  <SearchIcon aria-hidden="true" />
                </InputGroupAddon>
                <InputGroupInput
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  placeholder={
                    tab === "contract"
                      ? "搜索合同单号、名称或供应商"
                      : "搜索发票单号或供应商"
                  }
                  aria-label="搜索单据"
                />
              </InputGroup>

              <Filters
                fields={filterFields}
                query={filterQuery}
                onQueryChange={handleFilterChange}
                variant="basic"
                size="sm"
                labels={{
                  addFilter: "添加筛选",
                  clearAll: "清除",
                  builderEmpty: "还没有筛选条件",
                  builderEmptyHint: "按会计期间或状态缩小范围",
                  showRecords: "按以下条件筛选",
                }}
                operatorLabels={{ is: "等于", is_not: "不等于" }}
                compactChips
              />

              {search ? (
                <span className="text-muted-foreground text-xs">
                  搜索跨越全部月份，期间已暂停
                </span>
              ) : null}

              <div className="ml-auto flex items-center gap-1.5">
                {syncAt && !syncing ? (
                  <span
                    className="text-muted-foreground hidden text-xs sm:inline"
                    title={`上次同步 ${syncAt}`}
                  >
                    同步于 {formatSyncTime(syncAt)}
                  </span>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleSync()}
                  disabled={syncing}
                  title="立即从 NC 同步合同与发票"
                >
                  {syncing ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <RefreshCwIcon aria-hidden="true" className="size-3" />
                  )}
                  {syncing ? "同步中…" : "同步台账"}
                </Button>
                <a
                  href={exportHref}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                  title={`导出当前筛选结果（${tab === "contract" ? "合同" : "发票"}）`}
                >
                  <DownloadIcon aria-hidden="true" className="size-3" />
                  导出 CSV
                </a>
              </div>
            </div>

            <Separator />

            {error ? (
              <p className="text-destructive px-4 py-8 text-center text-sm">
                数据读取失败：{error}
              </p>
            ) : phone ? (
              <MobileLedgerCards
                tab={tab}
                rows={data.rows}
                emptyMessage={emptyText}
                onOpen={(row) =>
                  setAttachTarget({ kind: tab, billcode: row.billcode })
                }
              />
            ) : (
              <DataGridScrollArea>
                <DataGridTable />
              </DataGridScrollArea>
            )}

            <Separator />

            <FrameFooter>
              <div className="flex w-full items-center justify-between gap-4">
                <DataGridPagination />
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1 || loading}
                    onClick={() => handlePage(page - 1)}
                  >
                    上一页
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page >= data.pages || loading}
                    onClick={() => handlePage(page + 1)}
                  >
                    下一页
                  </Button>
                </div>
              </div>
            </FrameFooter>
          </FramePanel>
        </Frame>
      </DataGrid>

      <LedgerAttachmentsDialog
        target={attachTarget}
        onOpenChange={(open) => {
          if (!open) setAttachTarget(null)
        }}
        onChanged={() => {
          void load(tab, page)
        }}
      />
    </div>
  )
}
