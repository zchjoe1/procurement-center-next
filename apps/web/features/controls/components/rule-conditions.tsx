import { Fragment, type ReactNode } from "react"
import { Badge } from "@/components/reui/badge"
import {
  type FilterNode,
  type FilterQuery,
  type FilterRule,
} from "@/components/reui/filters/filters-types"
import { cn } from "cn"

import { isCountryCode, isManagedListId, isServiceId } from "./data"
import { conditionCount } from "./firewall-engine"
import { formatCount } from "./firewall-format"
import { RULE_FIELDS } from "./rule-fields"
import { CountryFace, ManagedListFace, ServiceFace } from "./value-faces"

const FIELD_BY_ID = new Map(RULE_FIELDS.map((field) => [field.id, field]))

/** "Both conditions", "Any of 4 conditions"; nested logic is never flattened
 *  into one all/any claim, so it reads "3 conditions in 2 parts". */
export function conditionSummary(query: FilterQuery) {
  const count = conditionCount(query)
  if (count === 1) return "1 condition"
  const parts = query.rules.filter((node) => conditionCount(node) > 0)
  if (parts.some((node) => node.type === "group")) {
    return `${count} conditions in ${parts.length} parts`
  }
  if (query.combinator === "and") {
    return count === 2 ? "Both conditions" : `All ${count} conditions`
  }
  return count === 2 ? "Either condition" : `Any of ${count} conditions`
}

function valueFace(field: string, value: unknown): ReactNode {
  const text = String(value)
  if (field === "country" && isCountryCode(text)) {
    return <CountryFace code={text} named={false} />
  }
  if (field === "list" && isManagedListId(text)) {
    return <ManagedListFace list={text} />
  }
  if (field === "service" && isServiceId(text)) {
    return <ServiceFace service={text} />
  }
  if (typeof value === "number") {
    return <span className="tabular-nums">{formatCount(value)}</span>
  }
  return <span>{text}</span>
}

function ConditionLine({ rule }: { rule: FilterRule }) {
  const fieldId = rule.path[0]
  const field = FIELD_BY_ID.get(fieldId)
  const operators =
    typeof field?.operators === "function"
      ? field.operators(field)
      : (field?.operators ?? [])
  const operator =
    operators.find((item) => item.value === rule.operator)?.label ??
    rule.operator
  const values = Array.isArray(rule.value) ? rule.value : [rule.value]
  return (
    <div className="flex min-w-0 items-start gap-1.5 text-xs leading-5">
      <span className="flex shrink-0 items-center gap-1.5">
        <span className="flex text-muted-foreground [&_svg]:size-3.5">
          {field?.icon}
        </span>
        <span className="font-medium text-foreground">
          {field?.label ?? fieldId}
        </span>
        <span className="text-muted-foreground">
          {rule.negated ? `not ${operator}` : operator}
        </span>
      </span>
      {/* Wrapped values stay under the first value, never under the label. */}
      <span className="flex min-w-0 flex-1 flex-wrap gap-1">
        {values.map((value) => (
          <Badge
            key={String(value)}
            variant="outline"
            className="max-w-full min-w-0 truncate"
          >
            {valueFace(fieldId, value)}
          </Badge>
        ))}
      </span>
    </div>
  )
}

/** Query layout: the and/or sits in a narrow lead column before every
 *  sibling but the first, so the conditions line up beside it. */
function NodeList({
  nodes,
  combinator,
}: {
  nodes: FilterNode[]
  combinator: FilterQuery["combinator"]
}) {
  const shown = nodes.filter((node) => conditionCount(node) > 0)
  return (
    <div className="grid min-w-0 grid-cols-[2rem_minmax(0,1fr)] gap-x-1 gap-y-2">
      {shown.map((node, index) => (
        <Fragment key={node.id}>
          <span className="text-xs leading-5 font-medium tracking-wide text-muted-foreground uppercase">
            {index > 0 ? combinator : null}
          </span>
          {node.type === "group" ? (
            <div className="flex min-w-0 flex-col gap-2 border-s ps-3">
              <span className="text-xs leading-5 text-muted-foreground">
                {node.combinator === "and" ? "All of" : "Any of"}
              </span>
              <NodeList nodes={node.rules} combinator={node.combinator} />
            </div>
          ) : (
            <ConditionLine rule={node} />
          )}
        </Fragment>
      ))}
    </div>
  )
}

export function ConditionList({
  query,
  className,
}: {
  query: FilterQuery
  className?: string
}) {
  if (conditionCount(query) === 0) {
    return (
      <p className={cn("text-xs text-muted-foreground", className)}>
        No conditions yet
      </p>
    )
  }
  return (
    <div className={className}>
      <NodeList nodes={query.rules} combinator={query.combinator} />
    </div>
  )
}
