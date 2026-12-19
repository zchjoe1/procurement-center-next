"use no memo"

import { createContext, useContext } from "react"
import {
  CodeBlock,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
} from "@/components/reui/code-block/code-block"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import {
  DataGridTableRowSelect,
  DataGridTableRowSelectAll,
} from "@/components/reui/data-grid/data-grid-table"
import { DataGridTableDndRowHandle } from "@/components/reui/data-grid/data-grid-table-dnd-rows"
import { type ColumnDef, type Row } from "@tanstack/react-table"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"

import { REFERENCE_MS, type Rule } from "./data"
import type { FirewallActions } from "./firewall"
import { expressionOf } from "./firewall-engine"
import { formatAgo, formatCount } from "./firewall-format"
import { CardRows, HOVER_TARGET, SlideToRead } from "./hover-parts"
import { UI_ICONS } from "./icons"
import { ConditionList, conditionSummary } from "./rule-conditions"
import { CODE_DENSITY } from "./sheet-parts"
import { ActionFace, DotSeparator, PersonAvatar } from "./value-faces"

type RuleRow = Row<DataGridFeatures, Rule>

/** The demo clock for the age labels, so live ticks never rebuild columns. */
export const RulesNowContext = createContext(REFERENCE_MS)

/** A disabled rule keeps its place in the order but reads as out of play. */
const dim = (rule: Rule) => !rule.enabled && "opacity-55"

/** The row menu trigger: sheets and confirms opened from the menu return here. */
export const ruleMenuId = (id: string) => `devops-4-rule-menu-${id}`
const ruleMenu = (id: string) => document.getElementById(ruleMenuId(id))

function RuleCell({ rule, actions }: { rule: Rule; actions: FirewallActions }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", dim(rule))}>
      <button
        type="button"
        aria-label={`Edit ${rule.name}`}
        onClick={(event) => actions.editRule(rule.id, event.currentTarget)}
        className="max-w-full cursor-pointer self-start truncate text-left text-sm font-medium text-foreground underline-offset-2 transition-colors hover:text-primary hover:underline"
      >
        {rule.name}
      </button>
      <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
        <span className="shrink-0 tabular-nums">{rule.id}</span>
        {rule.description ? (
          <>
            <DotSeparator />
            <span className="truncate">{rule.description}</span>
          </>
        ) : null}
      </span>
    </div>
  )
}

/** The expression on one line; hover lays the conditions out as structure,
 *  a click opens the rule to edit them. */
function MatchCell({
  rule,
  actions,
}: {
  rule: Rule
  actions: FirewallActions
}) {
  const now = useContext(RulesNowContext)
  const expression = expressionOf(rule.query)
  const summary = conditionSummary(rule.query)
  return (
    <HoverCard>
      {/* Pointing slides the expression to read it; lingering opens the
          structured card, so a pass across the grid never pops one. */}
      <HoverCardTrigger
        delay={1000}
        render={
          <button
            type="button"
            aria-label={`${summary}: ${expression}. Edit ${rule.name}`}
            onClick={(event) => actions.editRule(rule.id, event.currentTarget)}
            className={cn(
              "group/read flex w-full min-w-0 text-left text-xs text-foreground",
              HOVER_TARGET,
              dim(rule)
            )}
          />
        }
      >
        <SlideToRead text={expression} />
      </HoverCardTrigger>
      <HoverCardContent
        align="start"
        className="flex max-h-(--available-height) min-h-0 w-96 max-w-[calc(100vw-2rem)] flex-col gap-3 overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-sm font-medium">{rule.name}</span>
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              <span className="shrink-0 tabular-nums">{rule.id}</span>
              <DotSeparator />
              <span className="truncate">{summary}</span>
            </span>
          </div>
          <ActionFace action={rule.action} />
        </div>
        <Separator />
        <ConditionList query={rule.query} />
        <CodeBlock
          code={expression}
          language="text"
          highlight={false}
          wrap
          className={CODE_DENSITY}
        >
          <CodeBlockHeader className="min-h-8 gap-2 px-2.5">
            <CodeBlockTitle>Expression</CodeBlockTitle>
            <CodeBlockCopyButton
              className="ms-auto"
              labels={{ copy: "Copy expression", copied: "Copied" }}
            />
          </CodeBlockHeader>
        </CodeBlock>
        <Separator />
        <CardRows
          rows={[
            ["Hits in 24h", formatCount(rule.hits24h)],
            [
              "Last hit",
              rule.lastHitAt === null
                ? "Never"
                : formatAgo(rule.lastHitAt, now),
            ],
            ["Status", rule.enabled ? "Enabled" : "Disabled, skipped"],
          ]}
        />
      </HoverCardContent>
    </HoverCard>
  )
}

function HitsCell({ rule }: { rule: Rule }) {
  const now = useContext(RulesNowContext)
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", dim(rule))}>
      <span className="text-sm text-foreground tabular-nums">
        {formatCount(rule.hits24h)}
      </span>
      <span className="truncate text-xs text-muted-foreground tabular-nums">
        {rule.lastHitAt === null
          ? "Never hit"
          : `Last hit ${formatAgo(rule.lastHitAt, now)}`}
      </span>
    </div>
  )
}

function UpdatedCell({ rule }: { rule: Rule }) {
  const now = useContext(RulesNowContext)
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2 text-xs text-muted-foreground tabular-nums",
        dim(rule)
      )}
    >
      <PersonAvatar personId={rule.updatedBy} />
      <span className="truncate">{formatAgo(rule.updatedAt, now)}</span>
    </div>
  )
}

function ActionsCell({
  rule,
  index,
  total,
  actions,
}: {
  rule: Rule
  index: number
  total: number
  actions: FirewallActions
}) {
  return (
    <div className="flex">
      <DropdownMenu>
        <DropdownMenuTrigger
          id={ruleMenuId(rule.id)}
          render={
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`Actions for ${rule.name}`}
            />
          }
        >
          {UI_ICONS.more}
        </DropdownMenuTrigger>
        <DropdownMenuContent side="bottom" align="end" className="w-48">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Rule</DropdownMenuLabel>
            {/* The rule read whole. First here, not on the name: a rule's
                name already opens its form, the block's own gesture. */}
            <DropdownMenuItem
              onClick={() => actions.viewRule(rule.id, ruleMenu(rule.id))}
            >
              {UI_ICONS.view}
              View
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => actions.editRule(rule.id, ruleMenu(rule.id))}
            >
              {UI_ICONS.edit}
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => actions.duplicateRule(rule.id)}>
              {UI_ICONS.copy}
              Duplicate
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => actions.showMatches(rule.id)}>
              {UI_ICONS.view}
              View Matches
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>Priority</DropdownMenuLabel>
            <DropdownMenuItem
              disabled={index === 0}
              onClick={() => actions.moveRule(rule.id, "top")}
            >
              {UI_ICONS.arrowUp}
              Move to Top
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={index === total - 1}
              onClick={() => actions.moveRule(rule.id, "bottom")}
            >
              {UI_ICONS.arrowDown}
              Move to Bottom
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() =>
              actions.requestDeleteRules([rule.id], ruleMenu(rule.id))
            }
          >
            {UI_ICONS.trash}
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

export function createRuleColumns({
  total,
  actions,
}: {
  total: number
  actions: FirewallActions
}): ColumnDef<DataGridFeatures, Rule>[] {
  return [
    {
      id: "drag",
      header: () => <span className="sr-only">Reorder</span>,
      cell: () => (
        <div className="flex">
          <DataGridTableDndRowHandle />
        </div>
      ),
      size: 40,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      meta: { headerTitle: "Reorder", cellClassName: "pe-0!" },
    },
    {
      id: "select",
      header: () => <DataGridTableRowSelectAll />,
      cell: ({ row }: { row: RuleRow }) => (
        <div className="flex">
          <DataGridTableRowSelect row={row} />
        </div>
      ),
      size: 36,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      meta: { headerTitle: "Select", cellClassName: "pe-0!" },
    },
    {
      id: "order",
      header: "#",
      cell: ({ row }: { row: RuleRow }) => (
        <span
          className={cn(
            "text-sm text-muted-foreground tabular-nums",
            dim(row.original)
          )}
        >
          {row.index + 1}
        </span>
      ),
      size: 44,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      meta: { headerTitle: "Priority" },
    },
    {
      id: "rule",
      accessorKey: "name",
      header: "Rule",
      cell: ({ row }: { row: RuleRow }) => (
        <RuleCell rule={row.original} actions={actions} />
      ),
      size: 300,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      meta: { headerTitle: "Rule" },
    },
    {
      id: "action",
      accessorKey: "action",
      header: "Action",
      cell: ({ row }: { row: RuleRow }) => (
        <div className={cn("flex", dim(row.original))}>
          <ActionFace action={row.original.action} />
        </div>
      ),
      size: 124,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      meta: { headerTitle: "Action" },
    },
    {
      id: "match",
      header: "Match",
      cell: ({ row }: { row: RuleRow }) => (
        <MatchCell rule={row.original} actions={actions} />
      ),
      size: 232,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      meta: { headerTitle: "Match" },
    },
    {
      id: "hits",
      accessorKey: "hits24h",
      header: "Hits 24h",
      cell: ({ row }: { row: RuleRow }) => <HitsCell rule={row.original} />,
      size: 128,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      meta: { headerTitle: "Hits 24h" },
    },
    {
      id: "updated",
      accessorKey: "updatedAt",
      header: "Updated",
      cell: ({ row }: { row: RuleRow }) => <UpdatedCell rule={row.original} />,
      size: 112,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      meta: { headerTitle: "Updated" },
    },
    {
      id: "enabled",
      accessorKey: "enabled",
      header: "On",
      cell: ({ row }: { row: RuleRow }) => (
        <div className="flex">
          <Switch
            checked={row.original.enabled}
            aria-label={`Enable ${row.original.name}`}
            onCheckedChange={(checked) =>
              actions.setRulesEnabled([row.original.id], checked)
            }
          />
        </div>
      ),
      size: 64,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      meta: { headerTitle: "Enabled" },
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }: { row: RuleRow }) => (
        <ActionsCell
          rule={row.original}
          index={row.index}
          total={total}
          actions={actions}
        />
      ),
      size: 52,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      meta: { headerTitle: "Actions" },
    },
  ]
}
