"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  DataGrid,
  dataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridColumnVisibility } from "@/components/reui/data-grid/data-grid-column-visibility"
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert"
import { Filters } from "@/components/reui/filters/filters"
import {
  createFilterQuery,
  createFilterRule,
  flattenFilterConditions,
} from "@/components/reui/filters/filters-query"
import type { FilterCondition } from "@/components/reui/filters/filters-query"
import type {
  FilterField,
  FilterLabels,
  FilterQuery,
} from "@/components/reui/filters/filters-types"
import type { FilterOperatorLabels } from "@/components/reui/filters/filters-operators"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import {
  PaginationState,
  RowSelectionState,
  SortingState,
  useTable,
  type ColumnVisibilityState,
} from "@tanstack/react-table"
import { toast } from "sonner"

import { useIsMobile } from "@/hooks/use-mobile"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { TooltipProvider } from "@/components/ui/tooltip"
import { BulkActionBar } from "./bulk-action-bar"
import { createMemberColumns, RoleBadge, StatusBadge } from "./columns"
import {
  MEMBERS,
  ROLE_LABELS,
  ROLE_ORDER,
  STATUS_LABELS,
  STATUS_ORDER,
  mapApiUser,
  type ApiUser,
  type IMember,
  type MemberRole,
  type MemberStatus,
} from "./data"
import { MemberDetailSheet } from "./member-detail-sheet"
import { MembersOverview } from "./members-overview"
import { MobileMemberCards } from "./mobile-member-cards"
import { UserIcon, Users, ShieldCheckIcon, CircleDotIcon, UserPlusIcon, FilterIcon, FunnelXIcon, Settings2Icon, KeyRoundIcon } from "lucide-react"

// ── Helpers ──

function getActiveFilters(filters: FilterCondition[]) {
  return filters.filter((filter) => {
    const { operator, values } = filter
    // `empty` and `not_empty` take no value, so an empty `values` is the whole
    // condition rather than a half-filled one.
    if (operator === "empty" || operator === "not_empty") return true
    if (!values || values.length === 0) return false
    if (
      values.every((value) => typeof value === "string" && value.trim() === "")
    )
      return false
    if (values.every((value) => value === null || value === undefined))
      return false
    if (values.every((value) => Array.isArray(value) && value.length === 0))
      return false
    return true
  })
}

// `negated` is part of the key: negating a rule keeps the same field, operator
// and values, so leaving it out makes the chip's Negate action a no-op for the
// data even though the chip reads "not starts with".
function serializeActiveFiltersKey(active: FilterCondition[]) {
  return JSON.stringify(
    active.map((f) => ({
      field: f.field,
      operator: f.operator,
      values: f.values,
      negated: f.negated,
    }))
  )
}

function filterFieldValue(item: IMember, field: string): unknown {
  return item[field as keyof IMember]
}

function matchesMemberCondition(
  item: IMember,
  field: string,
  operator: string,
  values: unknown[]
): boolean {
  const raw = filterFieldValue(item, field)
  const fieldValue = raw != null ? raw : ""

  switch (operator) {
    case "is":
      return values.includes(fieldValue)
    case "is_not":
      return !values.includes(fieldValue)
    case "is_any_of":
      return values.some((v) => fieldValue === v)
    case "is_none_of":
      return !values.some((v) => fieldValue === v)
    case "contains": {
      const tokens = values.map((v) => String(v).trim()).filter(Boolean)
      if (tokens.length === 0) return true
      return tokens.some((token) =>
        String(fieldValue).toLowerCase().includes(token.toLowerCase())
      )
    }
    case "not_contains":
      return !values.some((v) =>
        String(fieldValue).toLowerCase().includes(String(v).toLowerCase())
      )
    case "starts_with":
      return values.some((v) =>
        String(fieldValue).toLowerCase().startsWith(String(v).toLowerCase())
      )
    case "ends_with":
      return values.some((v) =>
        String(fieldValue).toLowerCase().endsWith(String(v).toLowerCase())
      )
    case "empty":
      return fieldValue === "" || fieldValue == null
    case "not_empty":
      return fieldValue !== "" && fieldValue != null
    default:
      return true
  }
}

function applyFiltersToData(
  data: IMember[],
  filters: FilterCondition[]
): IMember[] {
  const active = getActiveFilters(filters)
  let result = [...data]
  active.forEach((filter) => {
    const { field, operator, values, negated } = filter
    result = result.filter((item) => {
      const matches = matchesMemberCondition(item, field, operator, values)
      // Negate swaps to the operator's declared inverse where there is one and
      // otherwise sets this flag, so "starts with" and "ends with" only read
      // right once the match is flipped here.
      return negated ? !matches : matches
    })
  })
  return result
}

const STATUS_OPTIONS: { value: MemberStatus; label: string }[] =
  STATUS_ORDER.map((status) => ({ value: status, label: STATUS_LABELS[status] }))

const ROLE_OPTIONS: { value: MemberRole; label: string }[] = ROLE_ORDER.map(
  (role) => ({ value: role, label: ROLE_LABELS[role] })
)

function renderSelectedCount(values: unknown[]) {
  if (values.length === 0) return "请选择…"
  if (values.length > 1) return `已选 ${values.length} 项`
  return null
}

/** Filters 公共组件文案覆盖：只换语言，不改视觉。 */
const FILTER_OPERATOR_LABELS: FilterOperatorLabels = {
  contains: "包含",
  not_contains: "不包含",
  starts_with: "开头是",
  ends_with: "结尾是",
  is: "等于",
  is_not: "不等于",
  is_any_of: "属于任一",
  is_none_of: "不属于",
  empty: "为空",
  not_empty: "不为空",
}

const FILTER_LABELS: Partial<FilterLabels> = {
  addFilter: "添加筛选",
  addCondition: "添加筛选",
  addConditionGroup: "添加条件组",
  clearAll: "全部清除",
  searchFields: "搜索字段…",
  searchOperators: "搜索操作符…",
  searchOptions: "搜索…",
  apply: "应用",
  clear: "清除",
  where: "满足",
  and: "且",
  or: "或",
  empty: "无结果",
  builderEmpty: "暂无筛选",
  groupPlaceholder: "拖拽筛选到此处",
}

/** DataGrid 公共组件的文案覆盖：只换语言，不改视觉。 */
const GRID_I18N = {
  rowsPerPage: "每页显示",
  paginationInfo: ({ from, to, count }: { from: number; to: number; count: number }) =>
    `${from} – ${to} / ${count} 条`,
  previousPage: "上一页",
  nextPage: "下一页",
  goToPage: (page: number) => `第 ${page} 页`,
  loading: "加载中…",
  empty: "暂无数据",
  selectRow: "选择该行",
  selectAll: "全选",
  columnsMenu: "列设置",
  filterSelectedCount: (count: number) => `已选 ${count} 项`,
  filterNoResults: "无匹配结果",
  filterClear: "清除筛选",
}

function createDefaultMemberFilters(): FilterQuery {
  return createFilterQuery([
    createFilterRule({
      id: "name-1",
      path: ["name"],
      operator: "contains",
      value: "",
    }),
  ])
}

// ── Main ──

async function fetchUsersPayload() {
  const [usersRes, meRes, resetsRes] = await Promise.all([
    fetch("/api/admin/users", { cache: "no-store" }),
    fetch("/api/auth/profile", { cache: "no-store" }),
    fetch("/api/admin/password-resets", { cache: "no-store" }).catch(() => null),
  ])
  const usersPayload = (await usersRes.json()) as {
    ok?: boolean
    users?: ApiUser[]
    error?: string
  }
  if (!usersRes.ok || !usersPayload.ok) {
    throw new Error(usersPayload.error ?? "加载用户失败")
  }
  const mePayload = (await meRes.json()) as {
    user?: { id?: number }
  }
  const me = mePayload.user?.id ?? 0
  const members = (usersPayload.users ?? []).map((u) => mapApiUser(u, me))
  let resets: { id: number; userId: number; username: string; createdAt: string }[] = []
  if (resetsRes?.ok) {
    const resetPayload = (await resetsRes.json().catch(() => null)) as
      | { requests?: { id: number; userId: number; username: string; createdAt: string }[] }
      | null
    resets = resetPayload?.requests ?? []
  }
  return { me, members, resets }
}

export function MembersGrid() {
  const router = useRouter()
  const isMobile = useIsMobile(640)
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  })
  const [sorting, setSorting] = useState<SortingState>([
    { id: "name", desc: false },
  ])
  const [columnVisibility, setColumnVisibility] =
    useState<ColumnVisibilityState>({})
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [filterQuery, setFilterQuery] = useState<FilterQuery>(
    createDefaultMemberFilters
  )
  const filters = useMemo(
    () => flattenFilterConditions(filterQuery),
    [filterQuery]
  )
  const [bulkRole, setBulkRole] = useState<MemberRole>("Member")

  const [activeMember, setActiveMember] = useState<IMember | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  const [isLoading, setIsLoading] = useState(false)
  const [rawData, setRawData] = useState<IMember[]>(MEMBERS)
  const [appliedFilters, setAppliedFilters] = useState<FilterCondition[]>(
    () => flattenFilterConditions(createDefaultMemberFilters())
  )
  const [currentId, setCurrentId] = useState(0)
  const [resetRequests, setResetRequests] = useState<
    { id: number; userId: number; username: string; createdAt: string }[]
  >([])

  const filteredData = useMemo(
    () => applyFiltersToData(rawData, appliedFilters),
    [rawData, appliedFilters]
  )

  // 真实数据：/api/admin/users + /api/auth/profile（识别当前登录账号）
  const loadUsers = useCallback(async () => {
    setIsLoading(true)
    try {
      const { me, members, resets } = await fetchUsersPayload()
      setCurrentId(me)
      setRawData(members)
      setResetRequests(resets)
    } catch {
      // 保留当前列表，不阻断交互
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    fetchUsersPayload()
      .then(({ me, members, resets }) => {
        if (cancelled) return
        setCurrentId(me)
        setRawData(members)
        setResetRequests(resets)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])
  const lastAppliedActiveKey = useRef<string>(
    serializeActiveFiltersKey(
      getActiveFilters(flattenFilterConditions(createDefaultMemberFilters()))
    )
  )

  const filterFields: FilterField[] = useMemo(
    () => [
      {
        id: "name",
        label: "用户",
        icon: (
          <UserIcon className="size-3.5" aria-hidden />
        ),
        type: "text",
        placeholder: "输入姓名或账号…",
      },
      {
        id: "role",
        label: "角色",
        icon: (
          <ShieldCheckIcon className="size-3.5" aria-hidden />
        ),
        type: "select",
        searchable: false,
        options: ROLE_OPTIONS,
        renderValue: ({ values }) => {
          const state = renderSelectedCount(values)
          if (state) return state

          return <RoleBadge role={values[0] as MemberRole} />
        },
      },
      {
        id: "status",
        label: "状态",
        icon: (
          <CircleDotIcon className="size-3.5" aria-hidden />
        ),
        type: "select",
        searchable: false,
        options: STATUS_OPTIONS,
        renderValue: ({ values }) => {
          const state = renderSelectedCount(values)
          if (state) return state

          return <StatusBadge status={values[0] as MemberStatus} />
        },
      },
    ],
    []
  )

  const simulateAsyncFiltering = useCallback(
    async (newFilters: FilterCondition[]) => {
      setIsLoading(true)
      await new Promise((resolve) => setTimeout(resolve, 400))
      setAppliedFilters(newFilters)
      setIsLoading(false)
    },
    []
  )

  const handleFiltersChange = useCallback(
    (nextQuery: FilterQuery) => {
      const newFilters = flattenFilterConditions(nextQuery)

      setFilterQuery(nextQuery)
      const newActive = getActiveFilters(newFilters)
      const nextKey = serializeActiveFiltersKey(newActive)
      if (nextKey === lastAppliedActiveKey.current) return
      lastAppliedActiveKey.current = nextKey
      setPagination((prev) => ({ ...prev, pageIndex: 0 }))
      setRowSelection({})
      void simulateAsyncFiltering(newFilters)
    },
    [simulateAsyncFiltering]
  )

  const handleView = useCallback((member: IMember) => {
    setActiveMember(member)
    setSheetOpen(true)
  }, [])

  // 统一的用户变更请求：接现有 /api/admin/users/[id]
  const mutate = useCallback(
    async (
      member: IMember,
      init: { method: "PATCH" | "DELETE"; body?: string },
      success: string
    ) => {
      setIsLoading(true)
      try {
        const res = await fetch(`/api/admin/users/${member.userId}`, {
          method: init.method,
          headers: init.body ? { "Content-Type": "application/json" } : undefined,
          body: init.body,
        })
        const payload = (await res.json()) as { ok?: boolean; error?: string }
        if (!res.ok || !payload.ok) {
          toast.error(payload.error ?? "操作失败")
          return
        }
        toast.success(success)
        await loadUsers()
      } catch {
        toast.error("网络错误，请稍后重试")
      } finally {
        setIsLoading(false)
      }
    },
    [loadUsers]
  )

  const handleEditRole = useCallback(
    (member: IMember) => {
      const next = member.rawRole === "admin" ? "viewer" : "admin"
      void mutate(
        member,
        { method: "PATCH", body: JSON.stringify({ role: next }) },
        `已将 ${member.name} 调整为${next === "admin" ? "管理员" : "普通用户"}`
      )
    },
    [mutate]
  )

  const handleApprove = useCallback(
    (member: IMember) =>
      void mutate(
        member,
        { method: "PATCH", body: JSON.stringify({ status: "approved" }) },
        `已批准 ${member.name}`
      ),
    [mutate]
  )

  const handleDisable = useCallback(
    (member: IMember) =>
      void mutate(
        member,
        { method: "PATCH", body: JSON.stringify({ status: "disabled" }) },
        `已禁用 ${member.name}`
      ),
    [mutate]
  )

  const handleRemove = useCallback(
    (member: IMember) =>
      void mutate(
        member,
        { method: "DELETE" },
        `已删除 ${member.name}`
      ),
    [mutate]
  )

  // 忽略一条「忘记密码」申请（不重置密码，仅清掉待处理提示）。
  const dismissResetRequest = useCallback(
    async (request: { id: number; username: string }) => {
      try {
        const res = await fetch(`/api/admin/password-resets?id=${request.id}`, {
          method: "DELETE",
        })
        const payload = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
        if (!res.ok || !payload.ok) {
          toast.error(payload.error ?? "操作失败")
          return
        }
        toast.success(`已忽略 ${request.username} 的重置申请`)
        await loadUsers()
      } catch {
        toast.error("网络错误，请稍后重试")
      }
    },
    [loadUsers]
  )

  // 管理员重置他人密码：PATCH 带 password≥6 位，接口会作废该账号全部会话。
  const handleResetPassword = useCallback(
    (member: IMember, password: string) =>
      void mutate(
        member,
        { method: "PATCH", body: JSON.stringify({ password }) },
        `已重置 ${member.name} 的密码，该账号需重新登录`
      ),
    [mutate]
  )

  const columns = useMemo(
    () =>
      createMemberColumns({
        onEditRole: handleEditRole,
        onView: handleView,
        onApprove: handleApprove,
        onDisable: handleDisable,
        onRemove: handleRemove,
        onResetPassword: handleResetPassword,
        currentId,
      }),
    [handleEditRole, handleView, handleApprove, handleDisable, handleRemove, handleResetPassword, currentId]
  )

  const [columnOrder, setColumnOrder] = useState<string[]>(
    columns.map((c) => c.id as string)
  )

  const table = useTable({
    features: dataGridFeatures,
    columns,
    data: filteredData,
    pageCount: Math.ceil(filteredData.length / pagination.pageSize),
    getRowId: (row) => row.id,
    state: {
      pagination,
      sorting,
      columnOrder,
      columnVisibility,
      rowSelection,
    },
    enableRowSelection: true,
    onColumnOrderChange: setColumnOrder,
    onColumnVisibilityChange: setColumnVisibility,
    onPaginationChange: setPagination,
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
  })

  const selectedCount = table.getSelectedRowModel().rows.length

  const handleClearSelection = useCallback(() => setRowSelection({}), [])

  // 批量改角色：bulkRole 是模板展示值，映射回业务的 admin / viewer
  const handleChangeRole = useCallback(async () => {
    const members = table
      .getSelectedRowModel()
      .rows.map((row) => row.original)
      .filter((m) => m.userId !== currentId)
    if (members.length === 0) return
    const nextRole = bulkRole === "Admin" ? "admin" : "viewer"
    setIsLoading(true)
    try {
      const results = await Promise.all(
        members.map(async (m) => {
          const res = await fetch(`/api/admin/users/${m.userId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ role: nextRole }),
          })
          const payload = (await res.json()) as { ok?: boolean; error?: string }
          return { ok: res.ok && payload.ok, error: payload.error, name: m.name }
        })
      )
      const failed = results.filter((r) => !r.ok)
      if (failed.length > 0) {
        toast.error(`${failed.length} 位用户变更失败：${failed[0].error ?? "未知错误"}`)
      } else {
        toast.success(`已将 ${results.length} 位用户调整为${nextRole === "admin" ? "管理员" : "普通用户"}`)
      }
      setRowSelection({})
      await loadUsers()
    } catch {
      toast.error("网络错误，请稍后重试")
    } finally {
      setIsLoading(false)
    }
  }, [table, bulkRole, currentId, loadUsers])

  // 批量批准（对待审批账号）
  const handleBulkResend = useCallback(async () => {
    const members = table
      .getSelectedRowModel()
      .rows.map((row) => row.original)
      .filter((m) => m.rawStatus === "pending")
    if (members.length === 0) return
    setIsLoading(true)
    try {
      const results = await Promise.all(
        members.map(async (m) => {
          const res = await fetch(`/api/admin/users/${m.userId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "approved" }),
          })
          const payload = (await res.json()) as { ok?: boolean; error?: string }
          return { ok: res.ok && payload.ok, error: payload.error }
        })
      )
      const failed = results.filter((r) => !r.ok)
      if (failed.length > 0) toast.error(`${failed.length} 位用户批准失败`)
      else toast.success(`已批准 ${results.length} 位用户`)
      setRowSelection({})
      await loadUsers()
    } catch {
      toast.error("网络错误，请稍后重试")
    } finally {
      setIsLoading(false)
    }
  }, [table, loadUsers])

  // 批量禁用（对已批准账号）
  const handleBulkDeactivate = useCallback(async () => {
    const members = table
      .getSelectedRowModel()
      .rows.map((row) => row.original)
      .filter((m) => m.rawStatus === "approved" && m.userId !== currentId)
    if (members.length === 0) return
    setIsLoading(true)
    try {
      const results = await Promise.all(
        members.map(async (m) => {
          const res = await fetch(`/api/admin/users/${m.userId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "disabled" }),
          })
          const payload = (await res.json()) as { ok?: boolean; error?: string }
          return { ok: res.ok && payload.ok, error: payload.error }
        })
      )
      const failed = results.filter((r) => !r.ok)
      if (failed.length > 0) toast.error(`${failed.length} 位用户禁用失败`)
      else toast.success(`已禁用 ${results.length} 位用户`)
      setRowSelection({})
      await loadUsers()
    } catch {
      toast.error("网络错误，请稍后重试")
    } finally {
      setIsLoading(false)
    }
  }, [table, currentId, loadUsers])

  const showClearButton = filters.length > 0

  // 点「查看待审批」：设置状态筛选 = 待审批。
  const showPendingOnly = useCallback(() => {
    const next = createFilterQuery([
      createFilterRule({
        id: "status-pending",
        path: ["status"],
        operator: "is",
        value: "Invited",
      }),
    ])
    lastAppliedActiveKey.current = "pending"
    setFilterQuery(next)
    setRowSelection({})
    simulateAsyncFiltering(flattenFilterConditions(next))
  }, [simulateAsyncFiltering])

  return (
    <TooltipProvider delay={200}>
      {/* Table */}
      <DataGrid
        table={table}
        isLoading={isLoading}
        loadingMode="skeleton"
        recordCount={filteredData.length}
        emptyMessage={
          !isLoading && filteredData.length === 0
            ? "没有符合条件的用户，请调整筛选条件。"
            : undefined
        }
        i18n={{ labels: GRID_I18N }}
        tableLayout={{
          columnsResizable: true,
          columnsMovable: true,
          columnsVisibility: true,
          headerSticky: true,
          dense: true,
        }}
      >
        <Frame spacing="sm" dense className="w-full">
          <FrameHeader className="flex-row items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <IconTile size="sm" aria-hidden="true">
                <Users />
              </IconTile>
              <div className="flex min-w-0 flex-col gap-0.5">
                <FrameTitle id="page-heading" className="text-balance">
                  用户管理
                </FrameTitle>
                <FrameDescription className="text-sm text-pretty">
                  管理成员账号、角色与审批。
                </FrameDescription>
              </div>
            </div>
            <Button
              type="button"
              size="default"
              onClick={() => {
                router.push("/sign-up")
              }}
            >
              <UserPlusIcon aria-hidden="true" />
              邀请用户
            </Button>
          </FrameHeader>
          <FramePanel className="bg-card p-0! shadow-none!">
            {resetRequests.length > 0 ? (
              <Alert variant="warning" className="rounded-none border-x-0 border-t-0">
                <KeyRoundIcon aria-hidden="true" />
                <AlertTitle>忘记密码申请待处理（{resetRequests.length}）</AlertTitle>
                <AlertDescription>
                  {resetRequests.map((request) => (
                    <div
                      key={request.id}
                      className="flex w-full flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-muted-foreground">
                        <span className="text-foreground font-medium">{request.username}</span>
                        {request.createdAt
                          ? ` · ${new Date(request.createdAt).toLocaleString("zh-CN", {
                              month: "numeric",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}`
                          : ""}
                        ：请在下方对应用户行点「重置密码」处理
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void dismissResetRequest(request)}
                      >
                        忽略
                      </Button>
                    </div>
                  ))}
                </AlertDescription>
              </Alert>
            ) : null}
            <MembersOverview members={rawData} onShowPending={showPendingOnly} />
            <div className="flex flex-wrap items-center justify-between gap-2 px-(--frame-panel-header-px) py-2.5">
              <Filters
                query={filterQuery}
                fields={filterFields}
                onQueryChange={handleFiltersChange}
                size="default"
                labels={FILTER_LABELS}
                operatorLabels={FILTER_OPERATOR_LABELS}
                trigger={
                  <Button
                    type="button"
                    size="default"
                    variant="outline"
                    aria-label="筛选"
                  >
                    <FilterIcon aria-hidden />
                    筛选
                  </Button>
                }
              />
              <div className="flex flex-wrap items-center gap-2">
                {showClearButton && (
                  <Button
                    type="button"
                    size="default"
                    variant="outline"
                    className="shrink-0"
                    onClick={() => {
                      const nextQuery = createDefaultMemberFilters()
                      const next = flattenFilterConditions(nextQuery)
                      lastAppliedActiveKey.current = serializeActiveFiltersKey(
                        getActiveFilters(next)
                      )
                      setFilterQuery(nextQuery)
                      setRowSelection({})
                      simulateAsyncFiltering(next)
                    }}
                    disabled={isLoading}
                  >
                    <FunnelXIcon aria-hidden />
                    清除
                  </Button>
                )}
                <DataGridColumnVisibility
                  table={table}
                  trigger={
                    <Button
                      type="button"
                      size="default"
                      variant="outline"
                      aria-label="显示设置"
                    >
                      <Settings2Icon aria-hidden="true" />
                      显示设置
                    </Button>
                  }
                />
              </div>
            </div>
            <Separator />
            {!isMobile && selectedCount > 0 ? (
              <>
                <BulkActionBar
                  selectedCount={selectedCount}
                  roleValue={bulkRole}
                  onRoleChange={setBulkRole}
                  onChangeRole={handleChangeRole}
                  onResendInvite={handleBulkResend}
                  onDeactivate={handleBulkDeactivate}
                  onClear={handleClearSelection}
                />
                <Separator />
              </>
            ) : null}
            {isMobile ? (
              <MobileMemberCards
                members={table.getRowModel().rows.map((row) => row.original)}
                onApprove={handleApprove}
                onDisable={handleDisable}
                onEditRole={handleEditRole}
                onView={handleView}
                currentId={currentId}
                emptyMessage="没有符合条件的用户，请调整筛选条件。"
              />
            ) : (
              <DataGridScrollArea>
                <DataGridTable />
              </DataGridScrollArea>
            )}
            <Separator />
            <FrameFooter>
              <DataGridPagination sizes={[10, 20, 30]} />
            </FrameFooter>
          </FramePanel>
        </Frame>
      </DataGrid>

      <MemberDetailSheet
        member={activeMember}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onEditRole={handleEditRole}
        currentId={currentId}
      />
    </TooltipProvider>
  )
}