import { type FilterOperatorLabels } from "@/components/reui/filters/filters-operators"
import { createFilterQuery } from "@/components/reui/filters/filters-query"
import {
  type FilterField,
  type FilterNode,
  type FilterQuery,
} from "@/components/reui/filters/filters-types"

import {
  COUNTRY_NAME,
  COUNTRY_ORDER,
  COUNTRY_REGION,
  FORMAT_ORDER,
  MANAGERS,
  REGION_LABEL,
  REGION_ORDER,
  STATUS_ORDER,
  type Store,
} from "./data"
import { UI_ICONS } from "./icons"
import type { Reading } from "./model"
import { CountryFlag, ManagerAvatar } from "./value-faces"

export const EMPTY_FILTER_QUERY: FilterQuery = createFilterQuery()

/** Short operator words keep the dropdown's operator column narrow. */
export const COMPACT_OPERATORS: FilterOperatorLabels = {
  is_any_of: "any of",
  is_none_of: "none of",
  gt: "over",
  lt: "under",
  between: "between",
}

const NUMBER_OPERATORS = [
  { value: "lt", label: "under" },
  { value: "gt", label: "over" },
  { value: "between", label: "between", arity: "range" as const },
]

export const STORE_FILTER_FIELDS: FilterField[] = [
  {
    id: "market",
    label: "Market",
    icon: UI_ICONS.globe,
    type: "select",
    options: COUNTRY_ORDER.map((code) => ({
      value: code,
      label: COUNTRY_NAME[code],
      icon: <CountryFlag code={code} />,
    })),
  },
  {
    id: "region",
    label: "Region",
    icon: UI_ICONS.globe,
    type: "select",
    options: REGION_ORDER.map((region) => ({
      value: region,
      label: REGION_LABEL[region],
    })),
  },
  {
    id: "format",
    label: "Format",
    icon: UI_ICONS.format,
    type: "select",
    options: FORMAT_ORDER.map((format) => ({ value: format, label: format })),
  },
  {
    id: "status",
    label: "Status",
    icon: UI_ICONS.checklist,
    type: "select",
    options: STATUS_ORDER.map((status) => ({ value: status, label: status })),
  },
  {
    id: "manager",
    label: "Manager",
    icon: UI_ICONS.owner,
    type: "select",
    options: MANAGERS.map((manager) => ({
      value: manager.id,
      label: manager.name,
      icon: <ManagerAvatar managerId={manager.id} />,
    })),
  },
  {
    id: "pace",
    label: "Goal Pace %",
    icon: UI_ICONS.target,
    type: "number",
    placeholder: "95",
    operators: NUMBER_OPERATORS,
  },
  {
    id: "returnRate",
    label: "Return Rate %",
    icon: UI_ICONS.warning,
    type: "number",
    placeholder: "9",
    operators: NUMBER_OPERATORS,
  },
  {
    id: "momentum",
    label: "KPIs Up",
    icon: UI_ICONS.trend,
    type: "number",
    placeholder: "4",
    operators: NUMBER_OPERATORS,
  },
]

// ── Evaluation ──

export interface StoreItem {
  store: Store
  reading: Reading
}

function readPath(item: StoreItem, path: string[]): unknown {
  switch (path[0]) {
    case "market":
      return item.store.market
    case "region":
      return COUNTRY_REGION[item.store.market]
    case "format":
      return item.store.format
    case "status":
      return item.store.status
    case "manager":
      return item.store.managerId
    case "pace":
      return item.reading.goal?.pace ?? null
    case "returnRate": {
      const rate = item.reading.kpis.returnRate.value
      return rate === null ? null : rate * 100
    }
    case "momentum":
      return item.reading.momentum.up
    default:
      return undefined
  }
}

const list = (value: unknown) => (Array.isArray(value) ? value : [value])
const num = (value: unknown) => Number(value)
const isBlank = (value: unknown) =>
  value === undefined || value === null || value === ""

const TESTS: Record<string, (actual: unknown, value: unknown) => boolean> = {
  is: (actual, value) => actual === value,
  is_not: (actual, value) => actual !== value,
  is_any_of: (actual, value) => list(value).includes(actual),
  is_none_of: (actual, value) => !list(value).includes(actual),
  gt: (actual, value) => !isBlank(actual) && num(actual) > num(value),
  lt: (actual, value) => !isBlank(actual) && num(actual) < num(value),
  between: (actual, value) => {
    const [from, to] = list(value).map(num)
    return !isBlank(actual) && num(actual) >= from && num(actual) <= to
  },
  empty: (actual) => isBlank(actual),
  not_empty: (actual) => !isBlank(actual),
}

/** A rule still being built (no value, half a range) constrains nothing. */
function isIncomplete(operator: string, value: unknown) {
  if (operator === "empty" || operator === "not_empty") return false
  if (isBlank(value)) return true
  return Array.isArray(value) && (value.length === 0 || value.some(isBlank))
}

/** null abstains: an unfinished rule must not satisfy an OR on its own. */
function evaluate(item: StoreItem, node: FilterNode): boolean | null {
  if (node.type === "group") {
    const votes = node.rules
      .map((child) => evaluate(item, child))
      .filter((vote): vote is boolean => vote !== null)
    if (votes.length === 0) return null
    return node.combinator === "and"
      ? votes.every(Boolean)
      : votes.some(Boolean)
  }
  const test = TESTS[node.operator]
  if (!test || isIncomplete(node.operator, node.value)) return null
  const result = test(readPath(item, node.path), node.value)
  return node.negated ? !result : result
}

export const matchesStoreFilters = (item: StoreItem, query: FilterNode) =>
  evaluate(item, query) ?? true