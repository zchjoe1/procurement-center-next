import { useImperativeHandle, useMemo, useState, type Ref } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Badge } from "@/components/reui/badge"
import { flattenFilterRules } from "@/components/reui/filters/filters-query"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"
import { Controller, useForm } from "react-hook-form"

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
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { useCopyFeedback } from "./copy-token"
import {
  EXPIRY_OPTIONS,
  HOUR,
  MANAGED_LISTS,
  PAYEE_LIST_CONFIG,
  payeeName,
  PAYEES,
  PERSON_BY_ID,
  type ManagedListId,
  type PayeeEntry,
  type PayeeListId,
  type Rule,
} from "./data"
import type { EntryDraft, FirewallActions } from "./firewall"
import { type LogEntry } from "./firewall-engine"
import {
  firstName,
  formatAgo,
  formatCount,
  formatLeft,
  plural,
} from "./firewall-format"
import { entriesOf } from "./firewall-store"
import { addEntrySchema, type AddEntryValues } from "./form-schemas"
import { LIST_ICONS, UI_ICONS } from "./icons"
import { FIELD_LABEL_LINE } from "./sheet-parts"

type ListTab = PayeeListId | "managed"

const LIST_IDS: PayeeListId[] = ["blocklist", "allowlist"]

export const entryMenuId = (id: string) => `devops-4-entry-menu-${id}`
const entryMenu = (id: string) => document.getElementById(entryMenuId(id))

/** What the console can ask of the lists: show the tab an entry is on. */
export type PayeeListsHandle = { show: (list: PayeeListId) => void }

/** The list's tone on its tile: red holds out, green lets in. */
const LIST_TONE: Record<PayeeListId, string> = {
  blocklist: "text-destructive",
  allowlist: "text-success",
}

/** Sampled actions each entry decided. */
function hitsByEntry(log: LogEntry[]) {
  const hits = new Map<string, number>()
  for (const entry of log) {
    if (entry.matched?.kind !== "list") continue
    hits.set(entry.matched.id, (hits.get(entry.matched.id) ?? 0) + 1)
  }
  return hits
}

const seenOn = (log: LogEntry[], list: ManagedListId) =>
  log.filter((entry) => entry.lists.includes(list)).length

/** One wording for an expiry on the row, the menu and the entry's sheet. */
export function expiryOf(entry: PayeeEntry, now: number) {
  if (entry.expiresAt === null) return "No expiry"
  const left = formatLeft(entry.expiresAt, now)
  return left === "expired" ? "Expired" : `${left} left`
}

const hitsText = (count: number) =>
  count > 0 ? plural(count, "hit") : "No hits"

/** A payee sits on one list at most, so only the unlisted can be added:
 *  one already listed is moved from its row. */
const unlisted = (entries: PayeeEntry[]) =>
  PAYEES.filter((payee) => !entries.some((entry) => entry.payee === payee.id))

/** Rules that read a managed list, so a list shows what leans on it. */
const rulesUsing = (rules: Rule[], list: ManagedListId) =>
  rules.filter((rule) =>
    flattenFilterRules(rule.query).some(
      (condition) =>
        condition.path[0] === "list" &&
        Array.isArray(condition.value) &&
        condition.value.includes(list)
    )
  ).length

/** Which of the two lists: the add form's choice, and the entry form's. */
export function ListChoice({
  value,
  onChange,
}: {
  value: PayeeListId
  onChange: (list: PayeeListId) => void
}) {
  return (
    <ToggleGroup
      multiple={false}
      value={[value]}
      onValueChange={(next: string[]) => {
        const list = LIST_IDS.find((item) => item === next[0])
        if (list) onChange(list)
      }}
      variant="outline"
      spacing={0}
      aria-label="List"
      className="w-full"
    >
      {LIST_IDS.map((list) => (
        <ToggleGroupItem key={list} value={list} className="flex-1">
          {LIST_ICONS[list]}
          {PAYEE_LIST_CONFIG[list].label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function AddEntryForm({
  defaultList,
  entries,
  onAdd,
  onDone,
}: {
  defaultList: PayeeListId
  entries: PayeeEntry[]
  onAdd: (draft: EntryDraft) => void
  onDone: () => void
}) {
  const payees = unlisted(entries)
  const items = payees.map((payee) => ({ value: payee.id, label: payee.name }))
  // React Hook Form with the schema's resolver, as every form in Margin.
  const form = useForm<AddEntryValues>({
    resolver: zodResolver(addEntrySchema),
    defaultValues: {
      list: defaultList,
      payee: payees[0]?.id ?? "",
      note: "",
      expiry: "never",
    },
  })

  const submit = form.handleSubmit((values) => {
    onAdd(values)
    onDone()
  })

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <FieldGroup className="gap-4">
        <Controller
          name="list"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel>List</FieldLabel>
              <ListChoice value={field.value} onChange={field.onChange} />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <Controller
          name="payee"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="devops-4-entry-payee">Payee</FieldLabel>
              <Select
                name={field.name}
                value={field.value}
                items={items}
                disabled={payees.length === 0}
                onValueChange={(value) => {
                  const payee = payees.find((item) => item.id === value)
                  if (payee) field.onChange(payee.id)
                }}
              >
                <SelectTrigger
                  ref={field.ref}
                  id="devops-4-entry-payee"
                  aria-invalid={fieldState.invalid}
                  className="w-full"
                >
                  <SelectValue placeholder="Every payee is listed" />
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectGroup>
                    {payees.map((payee) => (
                      <SelectItem key={payee.id} value={payee.id}>
                        {payee.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <Controller
          name="note"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="devops-4-entry-note">Note</FieldLabel>
              <Input
                {...field}
                id="devops-4-entry-note"
                autoComplete="off"
                placeholder="Why it is listed"
                aria-invalid={fieldState.invalid}
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <Controller
          name="expiry"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="devops-4-entry-expiry">Expires</FieldLabel>
              <Select
                name={field.name}
                value={field.value}
                items={EXPIRY_OPTIONS}
                onValueChange={(value) => {
                  const option = EXPIRY_OPTIONS.find(
                    (item) => item.value === value
                  )
                  if (option) field.onChange(option.value)
                }}
              >
                <SelectTrigger
                  id="devops-4-entry-expiry"
                  aria-invalid={fieldState.invalid}
                  className="w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectGroup>
                    {EXPIRY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
      </FieldGroup>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={payees.length === 0}>
          {UI_ICONS.plus}
          Add Entry
        </Button>
      </div>
    </form>
  )
}

/** Held open so the swap to Copied shows where it was asked for. */
function CopyPayeeItem({ value }: { value: string }) {
  const { copied, copy } = useCopyFeedback()
  return (
    <DropdownMenuItem closeOnClick={false} onClick={() => copy(value)}>
      {copied ? UI_ICONS.check : UI_ICONS.copy}
      {copied ? "Copied" : "Copy Payee ID"}
    </DropdownMenuItem>
  )
}

/** The menu's label carries the entry in full: the payee's number, the note
 *  the row truncates, who added it and when, and the time it has left. */
function EntryMenu({
  entry,
  hits,
  active,
  now,
  actions,
}: {
  entry: PayeeEntry
  hits: number
  active: boolean
  now: number
  actions: FirewallActions
}) {
  const other: PayeeListId =
    entry.list === "blocklist" ? "allowlist" : "blocklist"
  const name = payeeName(entry.payee)
  return (
    <DropdownMenu>
      {/* The id sits on the trigger itself: Base UI matches the open menu to
          its trigger by it, and confirms hand focus back through it. */}
      <DropdownMenuTrigger
        id={entryMenuId(entry.id)}
        render={
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            className={REVEAL}
            aria-label={`Actions for ${name}`}
          />
        }
      >
        {UI_ICONS.more}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-1">
            <span className="text-foreground">
              {name}{" "}
              <span className="text-xs font-normal text-muted-foreground tabular-nums">
                {entry.payee}
              </span>
            </span>
            <span className="text-pretty text-foreground">{entry.note}</span>
            <span className="tabular-nums">
              {`Added by ${firstName(PERSON_BY_ID[entry.addedBy].name)} ${formatAgo(entry.addedAt, now)}, ${expiryOf(entry, now).toLowerCase()}`}
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {/* The entry read whole, and its form; both come back to this menu. */}
        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={() => actions.viewEntry(entry.id, entryMenu(entry.id))}
          >
            {UI_ICONS.view}
            View
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => actions.editEntry(entry.id, entryMenu(entry.id))}
          >
            {UI_ICONS.edit}
            Edit
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {/* The row's filter button, here too for touch, which hides it. */}
          {hits > 0 ? (
            <DropdownMenuItem
              onClick={() => actions.toggleEntryMatches(entry.id)}
            >
              {UI_ICONS.rules}
              {active ? "Stop Filtering the Log" : "Show Actions in Log"}
            </DropdownMenuItem>
          ) : null}
          <CopyPayeeItem value={entry.payee} />
          <DropdownMenuItem onClick={() => actions.moveEntry(entry.id)}>
            {LIST_ICONS[other]}
            {`Move to ${PAYEE_LIST_CONFIG[other].label}`}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              actions.setEntryExpiry(
                entry.id,
                entry.expiresAt === null ? "24h" : "never"
              )
            }
          >
            {UI_ICONS.timer}
            {entry.expiresAt === null ? "Expire in 24 Hours" : "Keep Forever"}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onClick={() =>
            actions.requestRemoveEntry(entry.id, entryMenu(entry.id))
          }
        >
          {UI_ICONS.trash}
          Remove
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Full-bleed like the log rows beside it; the figures give way to the row's
 *  actions on hover or focus, while touch keeps both side by side. */
const FIGURES =
  "flex-col items-end gap-0.5 text-xs tabular-nums transition-opacity motion-reduce:transition-none pointer-fine:group-has-[:focus-visible]/row:opacity-0 pointer-fine:group-hover/row:opacity-0 pointer-fine:group-has-[[aria-expanded=true]]/row:opacity-0"

const REVEAL =
  "opacity-0 transition-opacity group-has-[:focus-visible]/row:opacity-100 group-hover/row:opacity-100 aria-expanded:opacity-100 motion-reduce:transition-none pointer-coarse:opacity-100"

function EntryRow({
  entry,
  hits,
  active,
  now,
  actions,
}: {
  entry: PayeeEntry
  hits: number
  active: boolean
  now: number
  actions: FirewallActions
}) {
  const name = payeeName(entry.payee)
  const expiry = expiryOf(entry, now)
  const endingSoon = entry.expiresAt !== null && entry.expiresAt - now < HOUR
  const hint = active
    ? "Stop filtering the log"
    : `Show ${plural(hits, "action")} in the log`
  return (
    <li className="group/row relative">
      <Item
        size="xs"
        className={cn(
          "items-start rounded-none px-(--frame-panel-px) pointer-fine:group-hover/row:bg-muted/50",
          active && "bg-muted/60 pointer-fine:group-hover/row:bg-muted/60"
        )}
      >
        <ItemMedia>
          {/* The Dashboard's raised tile (2026-11-17), its glyph still red
              or green: which list a payee is on is what the row says. */}
          <IconTile
            variant="elevated"
            size="sm"
            className={LIST_TONE[entry.list]}
            aria-hidden="true"
          >
            {LIST_ICONS[entry.list]}
          </IconTile>
        </ItemMedia>
        <ItemContent className="min-w-0 gap-0.5">
          {/* `flex` is restated: ItemTitle is a flex row, and through cn()
              `line-clamp-none` takes its display with the clamp, so the
              title came out a block. The name and the number then met with
              no gap, and the filter's glyph dropped to a line of its own,
              a 14px taller row on the click that narrows the log. */}
          <ItemTitle className="line-clamp-none flex max-w-full min-w-0 flex-wrap gap-x-2">
            {/* The name opens the entry's view, as a line's name does on the
                plan pages; at rest it is the block's label, to the pixel. */}
            <button
              type="button"
              aria-label={`View ${name}`}
              onClick={(event) =>
                actions.viewEntry(entry.id, event.currentTarget)
              }
              className="shrink-0 cursor-pointer text-xs underline-offset-2 transition-colors hover:text-primary hover:underline motion-reduce:transition-none"
            >
              {name}
            </button>
            {/* Whole or not at all: a narrow panel drops it, the menu keeps it. */}
            <span className="hidden shrink-0 text-xs font-normal text-muted-foreground tabular-nums @sm/panel:inline">
              {entry.payee}
            </span>
            {active ? (
              <span className="flex shrink-0 text-primary [&_svg]:size-3.5">
                {UI_ICONS.rules}
                <span className="sr-only">Filtering the log</span>
              </span>
            ) : null}
          </ItemTitle>
          <ItemDescription className="truncate text-xs">
            {entry.note}
          </ItemDescription>
        </ItemContent>
        <ItemActions className={FIGURES}>
          <span
            className={hits > 0 ? "text-foreground" : "text-muted-foreground"}
          >
            {hitsText(hits)}
          </span>
          <span
            className={cn(
              "flex items-center gap-1 [&_svg]:size-3",
              endingSoon ? "text-warning" : "text-muted-foreground"
            )}
          >
            {entry.expiresAt === null ? null : UI_ICONS.timer}
            {expiry}
          </span>
        </ItemActions>
        {/* Touch keeps its menu in view, so the figures stay clear of it. */}
        <span
          aria-hidden="true"
          className="hidden w-8 shrink-0 pointer-coarse:block"
        />
      </Item>
      <div className="absolute end-(--frame-panel-px) top-1/2 flex -translate-y-1/2 items-center gap-1">
        {hits > 0 ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-pressed={active}
                  aria-label={`${hint}, ${name}`}
                  onClick={() => actions.toggleEntryMatches(entry.id)}
                  className={cn(
                    REVEAL,
                    "aria-pressed:bg-muted pointer-coarse:hidden"
                  )}
                />
              }
            >
              {UI_ICONS.rules}
            </TooltipTrigger>
            <TooltipContent>{hint}</TooltipContent>
          </Tooltip>
        ) : null}
        <EntryMenu
          entry={entry}
          hits={hits}
          active={active}
          now={now}
          actions={actions}
        />
      </div>
    </li>
  )
}

function ManagedRow({
  list,
  rules,
  seen,
  now,
}: {
  list: (typeof MANAGED_LISTS)[number]
  rules: number
  seen: number
  now: number
}) {
  return (
    <li>
      <Item
        size="xs"
        className="items-start rounded-none px-(--frame-panel-px)"
      >
        <ItemMedia>
          {/* The Dashboard's raised tile, as the two lists' entries wear it,
              without their red or green: a managed list neither holds out
              nor lets in by itself (the developer's request, 2026-11-17;
              the block draws a plain outlined one). */}
          <IconTile variant="elevated" size="sm" aria-hidden="true">
            {LIST_ICONS[list.id]}
          </IconTile>
        </ItemMedia>
        <ItemContent className="min-w-0 gap-0.5">
          <ItemTitle className="max-w-full min-w-0">
            <span className="truncate">{list.label}</span>
          </ItemTitle>
          <ItemDescription className="truncate text-xs tabular-nums">
            {`${formatCount(list.entries)} entries, refreshed ${formatAgo(list.refreshedAt, now)}`}
          </ItemDescription>
        </ItemContent>
        <ItemActions className="flex-col items-end gap-0.5 text-xs tabular-nums">
          <span
            className={seen > 0 ? "text-foreground" : "text-muted-foreground"}
          >
            {hitsText(seen)}
          </span>
          <span className="text-muted-foreground">
            {rules === 0 ? "Unused" : `In ${plural(rules, "rule")}`}
          </span>
        </ItemActions>
      </Item>
    </li>
  )
}

export function PayeeListsFrame({
  ref,
  entries,
  rules,
  log,
  now,
  activeEntryId,
  actions,
}: {
  ref?: Ref<PayeeListsHandle>
  entries: PayeeEntry[]
  rules: Rule[]
  log: LogEntry[]
  now: number
  /** The entry the log is narrowed to, if any. */
  activeEntryId: string | null
  actions: FirewallActions
}) {
  const [tab, setTab] = useState<ListTab>("blocklist")
  const [addOpen, setAddOpen] = useState(false)
  useImperativeHandle(ref, () => ({ show: setTab }), [])
  const listed = tab === "managed" ? [] : entriesOf(entries, tab)
  const hits = useMemo(() => hitsByEntry(log), [log])

  const tabs: { value: ListTab; label: string; count: number }[] = [
    {
      value: "blocklist",
      label: PAYEE_LIST_CONFIG.blocklist.short,
      count: entriesOf(entries, "blocklist").length,
    },
    {
      value: "allowlist",
      label: PAYEE_LIST_CONFIG.allowlist.short,
      count: entriesOf(entries, "allowlist").length,
    },
    { value: "managed", label: "Managed", count: MANAGED_LISTS.length },
  ]

  return (
    <Frame dense spacing="default" className="h-full w-full">
      <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-px">
          <FrameTitle>Payee Lists</FrameTitle>
          <FrameDescription className="text-xs">
            Checked before any rule
          </FrameDescription>
        </div>
        <Popover open={addOpen} onOpenChange={setAddOpen}>
          <PopoverTrigger render={<Button type="button" variant="outline" />}>
            {UI_ICONS.plus}
            Add
          </PopoverTrigger>
          <PopoverContent align="end" className={cn("w-80", FIELD_LABEL_LINE)}>
            <AddEntryForm
              defaultList={tab === "allowlist" ? "allowlist" : "blocklist"}
              entries={entries}
              onAdd={(draft) => {
                actions.addEntry(draft)
                setTab(draft.list)
              }}
              onDone={() => setAddOpen(false)}
            />
          </PopoverContent>
        </Popover>
      </FrameHeader>

      <FramePanel className="@container/panel flex min-h-0 flex-col p-0">
        <Tabs
          value={tab}
          onValueChange={(value) => {
            const next = tabs.find((item) => item.value === value)
            if (next) setTab(next.value)
          }}
        >
          <TabsList
            variant="line"
            className="no-scrollbar h-10! w-full justify-start gap-2 overflow-x-auto border-b bg-transparent px-(--frame-panel-header-px) py-0! @xs/panel:gap-5"
          >
            {tabs.map((item) => (
              <TabsTrigger
                key={item.value}
                value={item.value}
                className="h-full! flex-none gap-1.5 px-1 after:-bottom-px!"
              >
                {item.label}
                <Badge variant="outline" radius="full" className="tabular-nums">
                  {item.count}
                </Badge>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {/* Beside the log it scrolls inside the row, floored just above ten
            log rows so a narrowed log never shrinks it; stacked, it grows. */}
        <div className="relative min-w-0 @4xl/firewall:min-h-119 @4xl/firewall:flex-1 @6xl/firewall:min-h-117">
          <div className="no-scrollbar scroll-fade-y @4xl/firewall:absolute @4xl/firewall:inset-0 @4xl/firewall:overflow-y-auto">
            {tab === "managed" ? (
              <ul aria-label="Managed lists" className="flex flex-col divide-y">
                {MANAGED_LISTS.map((list) => (
                  <ManagedRow
                    key={list.id}
                    list={list}
                    rules={rulesUsing(rules, list.id)}
                    seen={seenOn(log, list.id)}
                    now={now}
                  />
                ))}
              </ul>
            ) : listed.length === 0 ? (
              <Empty className="py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">{LIST_ICONS[tab]}</EmptyMedia>
                  <EmptyTitle>{`Empty ${PAYEE_LIST_CONFIG[tab].label}`}</EmptyTitle>
                  <EmptyDescription>
                    Add a payee to list it here.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <ul
                aria-label={PAYEE_LIST_CONFIG[tab].label}
                className="flex flex-col divide-y"
              >
                {listed.map((entry) => (
                  <EntryRow
                    key={entry.id}
                    entry={entry}
                    hits={hits.get(entry.id) ?? 0}
                    active={entry.id === activeEntryId}
                    now={now}
                    actions={actions}
                  />
                ))}
              </ul>
            )}
          </div>
        </div>
      </FramePanel>
    </Frame>
  )
}
