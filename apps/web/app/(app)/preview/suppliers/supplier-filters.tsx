"use client"

import { useEffect, useMemo, useState } from "react"
import {
  Building2Icon,
  GitBranchIcon,
  SearchIcon,
  ShieldCheckIcon,
} from "lucide-react"

import { Filters } from "@/components/reui/filters/filters"
import {
  createFilterQuery,
  createFilterRule,
  flattenFilterConditions,
  type FilterCondition,
} from "@/components/reui/filters/filters-query"
import type {
  FilterField,
  FilterQuery,
} from "@/components/reui/filters/filters-types"
import type { SupplierProfile } from "@/components/blocks/card-3/components/data"
import { LIFECYCLE_OPTIONS } from "@/components/blocks/solution-crm-3/components/data"

const QUALIFICATIONS = ["有效", "即将到期", "已过期"] as const
type Qualification = (typeof QUALIFICATIONS)[number]

function valueOf(profile: SupplierProfile, field: string): string {
  switch (field) {
    case "name":
      return profile.name
    case "company":
      return profile.contact.company
    case "lifecycle":
      return (
        LIFECYCLE_OPTIONS.find((o) => o.value === profile.contact.lifecycle)
          ?.label ?? profile.status
      )
    case "qualification":
      return profile.qualification
    default:
      return ""
  }
}

function conditionMatches(
  profile: SupplierProfile,
  condition: FilterCondition
): boolean {
  const raw = valueOf(profile, condition.field)
  const values = condition.values.map(String).filter(Boolean)
  if (values.length === 0) return true

  let hit = false
  switch (condition.operator) {
    case "contains":
      hit = values.some((v) => raw.includes(v))
      break
    case "not_contains":
      hit = !values.some((v) => raw.includes(v))
      break
    case "is":
    case "eq":
    case "is_any_of":
    case "has_any_of":
      hit = values.includes(raw)
      break
    case "is_not":
    case "neq":
    case "is_none_of":
      hit = !values.includes(raw)
      break
    default:
      hit = true
  }
  return condition.negated ? !hit : hit
}

export function SupplierFilters({
  profiles,
  total,
  onChange,
}: {
  profiles: SupplierProfile[]
  total: number
  onChange: (next: SupplierProfile[]) => void
}) {
  const [query, setQuery] = useState<FilterQuery>(
    () =>
      createFilterQuery([
        createFilterRule({
          id: "qualification-1",
          path: ["qualification"],
          operator: "is",
          value: "有效",
        }),
      ])
  )

  const fields = useMemo<FilterField[]>(() => {
    const companies = [...new Set(profiles.map((p) => p.contact.company))].sort(
      (a, b) => a.localeCompare(b, "zh-CN")
    )
    return [
      {
        id: "name",
        label: "供应商",
        icon: <SearchIcon className="size-3.5" aria-hidden />,
        type: "text",
        placeholder: "输入供应商名称",
      },
      {
        id: "company",
        label: "主营品类",
        icon: <Building2Icon className="size-3.5" aria-hidden />,
        type: "select",
        searchable: true,
        options: companies.map((company) => ({ value: company, label: company })),
      },
      {
        id: "lifecycle",
        label: "合作等级",
        icon: <GitBranchIcon className="size-3.5" aria-hidden />,
        type: "select",
        searchable: false,
        options: LIFECYCLE_OPTIONS as { value: string; label: string }[],
      },
      {
        id: "qualification",
        label: "资质状态",
        icon: <ShieldCheckIcon className="size-3.5" aria-hidden />,
        type: "select",
        searchable: false,
        options: QUALIFICATIONS.map((value) => ({ value, label: value })),
      },
    ]
  }, [profiles])

  const result = useMemo(() => {
    const conditions = flattenFilterConditions(query)
    return profiles.filter((profile) =>
      conditions.every((condition) => conditionMatches(profile, condition))
    )
  }, [query, profiles])

  useEffect(() => {
    onChange(result)
  }, [result, onChange])

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Filters
        fields={fields}
        query={query}
        onQueryChange={setQuery}
        showClear
        size="sm"
        labels={{
          addFilter: "添加筛选",
          clearAll: "清除全部",
          clear: "清除",
          apply: "应用",
          searchFields: "搜索字段…",
          searchOperators: "搜索条件…",
          searchOptions: "搜索…",
          where: "其中",
          and: "且",
          or: "或",
        }}
        operatorLabels={{
          contains: "包含",
          not_contains: "不包含",
          starts_with: "开头是",
          ends_with: "结尾是",
          is: "是",
          is_not: "不是",
          is_any_of: "属于任一",
          is_none_of: "不属于",
          empty: "为空",
          not_empty: "不为空",
        }}
      />
      <span className="text-muted-foreground text-xs tabular-nums">
        显示 {result.length} / {total} 家供应商
      </span>
    </div>
  )
}

export type { Qualification }
