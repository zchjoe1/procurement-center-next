import { type FilterOperatorLabels } from "@/components/reui/filters/filters-operators"
import {
  createFilterQuery,
  createFilterRule,
  flattenFilterRules,
  isFilterRuleComplete,
} from "@/components/reui/filters/filters-query"
import {
  type FilterNode,
  type FilterQuery,
} from "@/components/reui/filters/filters-types"

import { reviewState } from "./audit-query"
import type { AuditEvent, SavedView } from "./data-types"

export const EMPTY_FILTER_QUERY: FilterQuery = createFilterQuery()

/** Short operator words keep the chip and its menu narrow. */
export const COMPACT_OPERATORS: FilterOperatorLabels = {
  is_not: "is not",
  is_any_of: "any of",
  is_none_of: "none of",
  not_contains: "excludes",
  starts_with: "starts with",
  empty: "empty",
  not_empty: "not empty",
}

const view = (
  id: string,
  name: string,
  rules: { field: string; operator: string; value: unknown }[]
): SavedView => ({
  id,
  name,
  builtIn: true,
  query: createFilterQuery(
    rules.map((rule) =>
      createFilterRule({
        id: `${id}-${rule.field}`,
        path: [rule.field],
        operator: rule.operator,
        value: rule.value,
      })
    )
  ),
})

export const ALL_EVENTS_VIEW_ID = "view-all"
/** Exactly the Blocked Attempts queue, so 查看全部 lands on its count. */
export const OPEN_DENIALS_VIEW_ID = "view-open-denials"

export const BUILT_IN_VIEWS: SavedView[] = [
  view(ALL_EVENTS_VIEW_ID, "全部", []),
  view("view-us-payments", "US payments", [
    { field: "category", operator: "is", value: "payment" },
    { field: "environment", operator: "is", value: "us" },
  ]),
  view("view-credentials-cards", "Credentials and cards", [
    {
      field: "resourceType",
      operator: "is_any_of",
      value: ["credential", "card"],
    },
  ]),
  view("view-access", "Access changes", [
    { field: "category", operator: "is", value: "access" },
  ]),
  view("view-needs-review", "Needs review", [
    { field: "review", operator: "is", value: "needs_review" },
  ]),
  view(OPEN_DENIALS_VIEW_ID, "Open blocks", [
    { field: "outcome", operator: "is", value: "denied" },
    { field: "review", operator: "is", value: "needs_review" },
  ]),
  view("view-denied-failed", "待完善与异常", [
    { field: "outcome", operator: "is_any_of", value: ["denied", "failed"] },
  ]),
]

// ── Evaluation ──

function readPath(event: AuditEvent, path: string[]): unknown {
  // 供应商字段：列表/卡片/徽章同源（event.supplier）；空值统一成 ""，
  // 让「为空 / 不为空」对联系人的「—」与空地址一视同仁。台账事件没有
  // supplier，这些路径只在供应商页的筛选项里出现。
  const supplierText = (value: unknown) => {
    const text = String(value ?? "")
    return text === "—" ? "" : text
  }
  switch (path[0]) {
    case "actor":
      return event.actorId
    case "action":
      return event.action
    case "category":
      return event.category
    case "resource":
      return event.resource.name
    case "resourceType":
      return event.resource.type
    case "environment":
      return event.environment
    case "source":
      return event.source
    case "outcome":
      return event.outcome
    case "ip":
      return event.ip
    case "review":
      return reviewState(event)
    case "grade":
      return event.supplier?.grade ?? ""
    case "designated":
      return event.supplier?.designated ?? ""
    case "certCount":
      return event.supplier?.certCount ?? 0
    case "visitCount":
      return event.supplier?.visitCount ?? 0
    case "contact":
      return supplierText(event.supplier?.contact)
    case "address":
      return supplierText(event.supplier?.address)
    case "materials":
      return supplierText(event.supplier?.materials)
    default:
      return undefined
  }
}

const list = (value: unknown) => (Array.isArray(value) ? value : [value])
const text = (value: unknown) => String(value ?? "").toLowerCase()
const isBlank = (value: unknown) =>
  value === undefined || value === null || value === ""
const numberValue = (value: unknown) => {
  if (typeof value === "number") return value
  if (typeof value === "string" && value.trim() !== "") return Number(value)
  return Number.NaN
}

const TESTS: Record<string, (actual: unknown, value: unknown) => boolean> = {
  is: (actual, value) => actual === value,
  is_not: (actual, value) => actual !== value,
  is_any_of: (actual, value) => list(value).includes(actual),
  is_none_of: (actual, value) => !list(value).includes(actual),
  contains: (actual, value) => text(actual).includes(text(value)),
  not_contains: (actual, value) => !text(actual).includes(text(value)),
  starts_with: (actual, value) => text(actual).startsWith(text(value)),
  ends_with: (actual, value) => text(actual).endsWith(text(value)),
  empty: (actual) => isBlank(actual),
  not_empty: (actual) => !isBlank(actual),
  // 数值字段（供应商页的资质/考察张数）：值可能是数字输入框给出的字符串。
  eq: (actual, value) => numberValue(actual) === numberValue(value),
  neq: (actual, value) => numberValue(actual) !== numberValue(value),
  gt: (actual, value) => numberValue(actual) > numberValue(value),
  gte: (actual, value) => numberValue(actual) >= numberValue(value),
  lt: (actual, value) => numberValue(actual) < numberValue(value),
  lte: (actual, value) => numberValue(actual) <= numberValue(value),
  between: (actual, value) => {
    const [from, to] = list(value)
    return (
      numberValue(actual) >= numberValue(from) &&
      numberValue(actual) <= numberValue(to)
    )
  },
  not_between: (actual, value) => {
    const [from, to] = list(value)
    return !(
      numberValue(actual) >= numberValue(from) &&
      numberValue(actual) <= numberValue(to)
    )
  },
}

/** A rule still being built (no value yet) constrains nothing. */
function isIncomplete(operator: string, value: unknown) {
  if (operator === "empty" || operator === "not_empty") return false
  if (isBlank(value)) return true
  return Array.isArray(value) && (value.length === 0 || value.some(isBlank))
}

/** null abstains: an unfinished rule must not satisfy an OR on its own. */
function evaluate(event: AuditEvent, node: FilterNode): boolean | null {
  if (node.type === "group") {
    const votes = node.rules
      .map((child) => evaluate(event, child))
      .filter((vote): vote is boolean => vote !== null)
    if (votes.length === 0) return null
    return node.combinator === "and"
      ? votes.every(Boolean)
      : votes.some(Boolean)
  }
  const test = TESTS[node.operator]
  if (!test || isIncomplete(node.operator, node.value)) return null
  const result = test(readPath(event, node.path), node.value)
  return node.negated ? !result : result
}

export const matchesAuditFilters = (event: AuditEvent, query: FilterNode) =>
  evaluate(event, query) ?? true

/** What a query means, ignoring unfinished chips: equal keys filter alike. */
export function activeRulesKey(query: FilterQuery) {
  return JSON.stringify([
    query.combinator,
    flattenFilterRules(query)
      .filter(
        (rule) =>
          isFilterRuleComplete(rule) && !isIncomplete(rule.operator, rule.value)
      )
      .map((rule) => [rule.path, rule.operator, rule.value, !!rule.negated]),
  ])
}

/** Adds a rule, replacing any top-level rule on the same field. */
export function withRule(
  query: FilterQuery,
  rule: { field: string; operator: string; value: string }
): FilterQuery {
  return {
    ...query,
    rules: [
      ...query.rules.filter(
        (node) => node.type !== "rule" || node.path[0] !== rule.field
      ),
      createFilterRule({
        id: `narrow-${rule.field}-${rule.value}`,
        path: [rule.field],
        operator: rule.operator,
        value: rule.value,
      }),
    ],
  }
}
