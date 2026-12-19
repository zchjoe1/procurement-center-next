import { type FilterOperatorLabels } from "@/components/reui/filters/filters-operators"
import { createFilterQuery } from "@/components/reui/filters/filters-query"
import {
  type FilterField,
  type FilterNode,
  type FilterQuery,
} from "@/components/reui/filters/filters-types"

import { CONFIDENCE_LABEL, CONFIDENCE_LEVELS, OWNERS, SECTIONS } from "./data"
import { UI_ICONS } from "./icons"
import { IsoMark } from "./iso-icons"
import type { LineFigures, Tone } from "./model"
import { OwnerAvatar, TONE_LABEL, ToneGlyph } from "./value-faces"

export const EMPTY_FILTER_QUERY: FilterQuery = createFilterQuery()

/** Short operator words keep the dropdown's operator column narrow. */
export const COMPACT_OPERATORS: FilterOperatorLabels = {
  is_any_of: "any of",
  is_none_of: "none of",
  gt: "over",
  lt: "under",
  between: "between",
  empty: "empty",
  not_empty: "not empty",
}

const TONES: Tone[] = ["unfav", "within", "fav"]

const RANGE_OPERATORS = [
  { value: "lt", label: "under" },
  { value: "gt", label: "over" },
  { value: "between", label: "between", arity: "range" as const },
]

export const LINE_FILTER_FIELDS: FilterField[] = [
  {
    id: "section",
    label: "Section",
    icon: UI_ICONS.layers,
    type: "select",
    options: SECTIONS.map((section) => ({
      value: section.id,
      label: section.label,
      icon: (
        <IsoMark
          section={section.id}
          surface="var(--popover)"
          className="size-4 text-muted-foreground"
        />
      ),
    })),
  },
  {
    id: "status",
    label: "Status",
    icon: UI_ICONS.checklist,
    type: "select",
    options: TONES.map((tone) => ({
      value: tone,
      label: TONE_LABEL[tone],
      icon: <ToneGlyph tone={tone} />,
    })),
  },
  {
    id: "variance",
    label: "Variance %",
    icon: UI_ICONS.variance,
    type: "number",
    placeholder: "5",
    operators: RANGE_OPERATORS,
  },
  {
    id: "owner",
    label: "Owner",
    icon: UI_ICONS.owner,
    type: "select",
    options: OWNERS.map((owner) => ({
      value: owner.id,
      label: owner.name,
      icon: <OwnerAvatar ownerId={owner.id} />,
    })),
  },
  {
    id: "confidence",
    label: "Confidence",
    icon: UI_ICONS.target,
    type: "select",
    options: CONFIDENCE_LEVELS.map((level) => ({
      value: level,
      label: CONFIDENCE_LABEL[level],
    })),
  },
]

// ── Evaluation ──

function readPath(item: LineFigures, path: string[]) {
  switch (path[0]) {
    case "section":
      return item.line.section
    case "owner":
      return item.line.ownerId
    case "status":
      return item.tone
    case "variance":
      return item.variancePct === null
        ? null
        : Math.round(item.variancePct * 10) / 10
    case "confidence":
      return item.line.confidence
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
    return !isBlank(actual) && num(actual) >= from! && num(actual) <= to!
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
function evaluate(item: LineFigures, node: FilterNode): boolean | null {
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

export const matchesLineFilters = (item: LineFigures, query: FilterNode) =>
  evaluate(item, query) ?? true
