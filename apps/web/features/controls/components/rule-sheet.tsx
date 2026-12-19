import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Badge } from "@/components/reui/badge"
import {
  CodeBlock,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
} from "@/components/reui/code-block/code-block"
import { Filters } from "@/components/reui/filters/filters"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { cn } from "cn"
import { Controller, useForm, useWatch } from "react-hook-form"

import { Button } from "@/components/ui/button"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import { CopyToken } from "./copy-token"
import {
  ACTION_CONFIG,
  ACTION_ORDER,
  EXPIRY_OPTIONS,
  isRuleAction,
  NEW_RULE_DRAFT,
  PERSON_BY_ID,
  PLACEMENT_OPTIONS,
  type Rule,
  type RuleAction,
  type RuleDraft,
} from "./data"
import type { FirewallActions } from "./firewall"
import {
  conditionCount,
  expressionOf,
  matchesQuery,
  ruleIdsOf,
  type FirewallRequest,
  type LogEntry,
} from "./firewall-engine"
import {
  firstName,
  formatAgo,
  formatCount,
  formatFull,
  formatIn,
  plural,
} from "./firewall-format"
import { ruleSchema, type RuleValues } from "./form-schemas"
import { ACTION_ICONS, UI_ICONS } from "./icons"
import { ConditionList } from "./rule-conditions"
import { RULE_FIELDS, RULE_LABELS } from "./rule-fields"
import {
  CODE_DENSITY,
  FactGroup,
  FIELD_LABEL_LINE,
  SampledList,
  SHEET_FOOTER,
  SHEET_SHELL,
  TAB_TRIGGER,
} from "./sheet-parts"
import {
  ActionFace,
  DotSeparator,
  PersonFace,
  RequestLine,
} from "./value-faces"

export type RuleSheetState = {
  /** `view` reads a rule; `edit` and `create` are the block's form. */
  mode: "create" | "edit" | "view"
  ruleId?: string
  /** A create seeded from a request: its conditions and name. */
  seed?: Partial<RuleDraft>
  /** Set when the form came from the view: Save and Cancel go back there. */
  fromView?: boolean
  /** Bumped on every open, so each open seeds a fresh form. */
  session: number
}

type SheetTab = "rule" | "matches"

const NAME_ID = "devops-4-rule-name"
const PREVIEW_ROWS = 4

function initialValues(
  rule: Rule | null,
  seed?: Partial<RuleDraft>
): RuleValues {
  const base = rule ?? { ...NEW_RULE_DRAFT, ...seed }
  return {
    name: base.name,
    description: base.description,
    action: base.action,
    query: base.query,
    enabled: base.enabled,
    expiry: rule?.expiresAt ? "current" : "never",
    placement: "top",
  }
}

function toDraft(
  values: RuleValues,
  rule: Rule | null,
  now: number
): RuleDraft {
  const ms = EXPIRY_OPTIONS.find((option) => option.value === values.expiry)?.ms
  return {
    name: values.name.trim(),
    description: values.description.trim(),
    action: values.action,
    query: values.query,
    enabled: values.enabled,
    expiresAt:
      values.expiry === "current"
        ? (rule?.expiresAt ?? null)
        : ms
          ? now + ms
          : null,
  }
}

function ActionChoices({
  value,
  onChange,
}: {
  value: RuleAction
  onChange: (action: RuleAction) => void
}) {
  return (
    <RadioGroup
      value={value}
      onValueChange={(next) => {
        if (isRuleAction(next)) onChange(next)
      }}
      aria-label="Action"
      className="grid gap-2 sm:grid-cols-2"
    >
      {ACTION_ORDER.map((action) => {
        const id = `devops-4-action-${action}`
        return (
          <FieldLabel key={action} htmlFor={id}>
            <Field orientation="horizontal" className="items-start">
              <FieldContent className="min-w-0 gap-0.5">
                <FieldTitle className="[&_svg:not([class*=size-])]:size-4">
                  <span className="flex text-muted-foreground">
                    {ACTION_ICONS[action]}
                  </span>
                  {ACTION_CONFIG[action].label}
                </FieldTitle>
                <FieldDescription className="text-xs">
                  {ACTION_CONFIG[action].description}
                </FieldDescription>
              </FieldContent>
              <RadioGroupItem id={id} value={action} />
            </Field>
          </FieldLabel>
        )
      })}
    </RadioGroup>
  )
}

/** The draft against the newest requests: what it would have met. */
function MatchPreview({
  matched,
  total,
  complete,
}: {
  matched: FirewallRequest[]
  total: number
  complete: boolean
}) {
  return (
    <Frame dense spacing="default" className="w-full">
      <FrameHeader className="flex-row items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-px">
          <FrameTitle>Recent Activity</FrameTitle>
          <FrameDescription className="text-xs tabular-nums">
            {complete
              ? `Meets ${formatCount(matched.length)} of the last ${formatCount(total)} actions`
              : "Add a condition to preview matches"}
          </FrameDescription>
        </div>
      </FrameHeader>
      {complete && matched.length > 0 ? (
        <FramePanel className="p-0">
          <ul aria-label="Matching actions" className="flex flex-col divide-y">
            {matched.slice(0, PREVIEW_ROWS).map((request) => (
              <li key={request.id} className="px-(--frame-panel-px) py-2">
                <RequestLine
                  at={request.at}
                  ip={request.ip}
                  method={request.method}
                  path={request.path}
                />
              </li>
            ))}
          </ul>
        </FramePanel>
      ) : null}
    </Frame>
  )
}

function MatchesTab({
  rule,
  log,
  now,
  onShowInLog,
}: {
  rule: Rule
  log: LogEntry[]
  now: number
  onShowInLog: () => void
}) {
  const matches = useMemo(
    () => log.filter((entry) => ruleIdsOf(entry).includes(rule.id)),
    [log, rule.id]
  )

  return (
    <div className="flex flex-col gap-5">
      <FactGroup
        title="Activity"
        facts={[
          {
            label: "Hits 24h",
            value: (
              <span className="tabular-nums">{formatCount(rule.hits24h)}</span>
            ),
          },
          {
            label: "Last hit",
            value: (
              <span className="tabular-nums">
                {rule.lastHitAt === null
                  ? "Never"
                  : formatAgo(rule.lastHitAt, now)}
              </span>
            ),
          },
          {
            label: "Created by",
            value: <PersonFace personId={rule.createdBy} />,
          },
          {
            label: "Updated",
            value: (
              <span className="flex min-w-0 items-center gap-1.5">
                <PersonFace personId={rule.updatedBy} />
                <DotSeparator />
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  {formatAgo(rule.updatedAt, now)}
                </span>
              </span>
            ),
          },
        ]}
      />

      <SampledList
        heading={`In the sampled log, ${plural(matches.length, "event")}`}
        label="Matched events"
        matches={matches}
        empty={{
          title: "No Sampled Matches",
          description: rule.enabled
            ? "Nothing in the last half hour met this rule."
            : "A disabled rule meets nothing.",
        }}
        onShowInLog={onShowInLog}
      />
    </div>
  )
}

/** The conditions as the one line the engine reads, with a copy. */
function ExpressionBlock({ code }: { code: string }) {
  return (
    <CodeBlock
      code={code}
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
  )
}

/** The band over the sheet. A rule that exists shows its id, name, action
 *  and place, the same over its view and its form; a new one its title. */
function RuleBand({
  rule,
  rules,
  now,
}: {
  rule: Rule | null
  rules: Rule[]
  now: number
}) {
  const position = rule ? rules.findIndex((item) => item.id === rule.id) : -1
  return (
    <div className="flex shrink-0 flex-col gap-1 border-b px-5 py-3.5">
      <div className="flex items-center justify-between gap-2">
        {rule ? (
          <CopyToken key={rule.id} value={rule.id} label="rule ID" />
        ) : (
          <SheetTitle className="min-w-0">New Rule</SheetTitle>
        )}
        <SheetClose
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="-me-1"
              aria-label="Close"
            />
          }
        >
          {UI_ICONS.close}
        </SheetClose>
      </div>
      {rule ? (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <SheetTitle className="min-w-0 truncate">{rule.name}</SheetTitle>
          <ActionFace action={rule.action} level="heading" />
          {rule.enabled ? null : <Badge variant="outline">Disabled</Badge>}
        </div>
      ) : null}
      <SheetDescription>
        {rule ? (
          <span className="flex min-w-0 flex-wrap items-center gap-1.5 tabular-nums">
            {`Priority ${position + 1} of ${rules.length}`}
            <DotSeparator />
            {`Updated by ${firstName(PERSON_BY_ID[rule.updatedBy].name)} ${formatAgo(rule.updatedAt, now)}`}
          </span>
        ) : (
          "Judged in priority order, before managed safeguards."
        )}
      </SheetDescription>
    </div>
  )
}

/** A rule's two panels under one scroll body: the rule itself, as a form or
 *  as a read, and what it met. */
function RuleTabs({
  rulePanel,
  matchesPanel,
}: {
  rulePanel: ReactNode
  matchesPanel: ReactNode
}) {
  const [tab, setTab] = useState<SheetTab>("rule")
  return (
    <Tabs
      value={tab}
      onValueChange={(next) => {
        if (next === "rule" || next === "matches") setTab(next)
      }}
      className="flex min-h-0 flex-1 flex-col gap-0"
    >
      <TabsList
        variant="line"
        className="h-auto w-full shrink-0 justify-start gap-5 border-b px-5 py-0 group-data-horizontal/tabs:h-auto"
      >
        <TabsTrigger value="rule" className={TAB_TRIGGER}>
          Rule
        </TabsTrigger>
        <TabsTrigger value="matches" className={TAB_TRIGGER}>
          Matches
        </TabsTrigger>
      </TabsList>
      <div className="no-scrollbar min-h-0 flex-1 scroll-fade-y scroll-py-10 overflow-y-auto">
        <div className="flex flex-col px-5 py-5">
          <TabsContent value="rule">{rulePanel}</TabsContent>
          <TabsContent value="matches">{matchesPanel}</TabsContent>
        </div>
      </div>
    </Tabs>
  )
}

// ── View: a rule read, with Edit and Delete under it ──

const SECTION_TITLE = "text-xs font-medium text-muted-foreground"

/** The form's order, read: what the rule is, when it applies, what then. */
function RuleRead({ rule, now }: { rule: Rule; now: number }) {
  return (
    <div className="flex flex-col gap-5">
      <FactGroup
        title="Rule"
        facts={[
          {
            label: "Description",
            value: rule.description ? (
              <span className="min-w-0 text-pretty">{rule.description}</span>
            ) : (
              <span className="text-muted-foreground">None</span>
            ),
          },
          {
            label: "Status",
            value: rule.enabled ? "Enabled" : "Disabled, skipped",
          },
          {
            label: "Expires",
            value:
              rule.expiresAt === null ? (
                "Never"
              ) : (
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 tabular-nums">
                  {formatFull(rule.expiresAt)}
                  <span className="text-muted-foreground">
                    {formatIn(rule.expiresAt, now)}
                  </span>
                </span>
              ),
          },
        ]}
      />

      <section className="flex min-w-0 flex-col gap-3">
        <h3 className={SECTION_TITLE}>When</h3>
        <ConditionList query={rule.query} />
        <ExpressionBlock code={expressionOf(rule.query)} />
      </section>

      <section className="flex min-w-0 flex-col gap-3">
        <h3 className={SECTION_TITLE}>Then</h3>
        <p className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
          <ActionFace action={rule.action} />
          <span className="text-muted-foreground">
            {ACTION_CONFIG[rule.action].description}
          </span>
        </p>
      </section>
    </div>
  )
}

function RuleView({
  rule,
  rules,
  log,
  now,
  actions,
  editRef,
  onEdit,
}: {
  rule: Rule
  rules: Rule[]
  log: LogEntry[]
  now: number
  actions: FirewallActions
  /** Focus lands here when the form hands the sheet back. */
  editRef: Ref<HTMLButtonElement>
  onEdit: () => void
}) {
  return (
    <>
      <RuleBand rule={rule} rules={rules} now={now} />
      <RuleTabs
        rulePanel={<RuleRead rule={rule} now={now} />}
        matchesPanel={
          <MatchesTab
            rule={rule}
            log={log}
            now={now}
            onShowInLog={() => actions.showMatches(rule.id)}
          />
        }
      />
      {/* The form's footer: the destructive action apart, the next step last. */}
      <div className={SHEET_FOOTER}>
        <Button
          type="button"
          variant="destructive"
          onClick={(event) =>
            actions.requestDeleteRules([rule.id], event.currentTarget)
          }
        >
          {UI_ICONS.trash}
          Delete
        </Button>
        <div className="ms-auto flex items-center gap-2">
          <SheetClose render={<Button type="button" variant="outline" />}>
            Done
          </SheetClose>
          <Button ref={editRef} type="button" onClick={onEdit}>
            {UI_ICONS.edit}
            Edit Rule
          </Button>
        </div>
      </div>
    </>
  )
}

// ── Form: the block's, for a new rule and for one that exists ──

function RuleForm({
  sheet,
  rule,
  rules,
  recent,
  log,
  now,
  actions,
  onClose,
  onBack,
}: {
  sheet: RuleSheetState
  rule: Rule | null
  rules: Rule[]
  recent: FirewallRequest[]
  log: LogEntry[]
  now: number
  actions: FirewallActions
  onClose: () => void
  /** Set when the form came from the view: Save and Cancel go back there. */
  onBack?: () => void
}) {
  const editing = sheet.mode === "edit" && rule !== null
  // React Hook Form with the schema's resolver, as every form in Margin: it
  // validates on Save, then on every change, and focuses the first field it
  // refuses. The block's form had no <form> element and keeps none: Enter in
  // a condition's inline value would otherwise save the rule.
  const form = useForm<RuleValues>({
    resolver: zodResolver(ruleSchema),
    defaultValues: initialValues(editing ? rule : null, sheet.seed),
  })
  const { isDirty } = form.formState
  const query = useWatch({ control: form.control, name: "query" })

  const complete = conditionCount(query) > 0
  const matched = useMemo(
    () =>
      complete ? recent.filter((request) => matchesQuery(request, query)) : [],
    [complete, recent, query]
  )
  const expiryItems = [
    ...(editing && rule.expiresAt
      ? [
          {
            value: "current" as const,
            label: `As set, ${formatIn(rule.expiresAt, now)}`,
          },
        ]
      : []),
    ...EXPIRY_OPTIONS,
  ]

  const submit = form.handleSubmit((values) => {
    const draft = toDraft(values, rule, now)
    if (editing) actions.saveRule(rule.id, draft)
    else actions.createRule(draft, values.placement)
    if (onBack) onBack()
    else onClose()
  })

  const fields = (
    <FieldGroup className="gap-6">
      <FieldGroup className="gap-4">
        <Controller
          name="name"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={NAME_ID}>Name</FieldLabel>
              <Input
                {...field}
                id={NAME_ID}
                autoComplete="off"
                placeholder="Hold large payment releases"
                aria-invalid={fieldState.invalid}
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <Controller
          name="description"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="devops-4-rule-description">
                Description
              </FieldLabel>
              <Input
                {...field}
                id="devops-4-rule-description"
                autoComplete="off"
                placeholder="What this rule protects"
                aria-invalid={fieldState.invalid}
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
      </FieldGroup>

      <Controller
        name="query"
        control={form.control}
        render={({ field, fieldState }) => (
          <FieldSet
            // The builder takes no ref, so focus goes to its flagged part,
            // else its first button: RHF calls this when it refuses the set.
            ref={(element: HTMLFieldSetElement | null) =>
              field.ref(
                element && {
                  focus: () =>
                    element
                      .querySelector<HTMLElement>(
                        "[aria-invalid=true], [data-slot=filters] button"
                      )
                      ?.focus(),
                }
              )
            }
            className="gap-3"
            data-invalid={fieldState.invalid}
          >
            <FieldLegend variant="label">When</FieldLegend>
            <Filters
              variant="advanced"
              advancedMode="inline"
              fields={RULE_FIELDS}
              labels={RULE_LABELS}
              query={field.value}
              onQueryChange={field.onChange}
              className="w-full"
            />
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            <ExpressionBlock code={expressionOf(field.value)} />
          </FieldSet>
        )}
      />

      <Controller
        name="action"
        control={form.control}
        render={({ field, fieldState }) => (
          <FieldSet className="gap-3" data-invalid={fieldState.invalid}>
            <FieldLegend variant="label">Then</FieldLegend>
            <ActionChoices value={field.value} onChange={field.onChange} />
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </FieldSet>
        )}
      />

      <FieldGroup className="grid gap-4 sm:grid-cols-2">
        <Controller
          name="expiry"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="devops-4-rule-expiry">Expires</FieldLabel>
              <Select
                name={field.name}
                value={field.value}
                items={expiryItems}
                onValueChange={(next) => {
                  const option = expiryItems.find((item) => item.value === next)
                  if (option) field.onChange(option.value)
                }}
              >
                <SelectTrigger
                  id="devops-4-rule-expiry"
                  aria-invalid={fieldState.invalid}
                  className="w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectGroup>
                    {expiryItems.map((option) => (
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
        {editing ? null : (
          <Controller
            name="placement"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="devops-4-rule-placement">
                  Priority
                </FieldLabel>
                <Select
                  name={field.name}
                  value={field.value}
                  items={PLACEMENT_OPTIONS}
                  onValueChange={(next) => {
                    const option = PLACEMENT_OPTIONS.find(
                      (item) => item.value === next
                    )
                    if (option) field.onChange(option.value)
                  }}
                >
                  <SelectTrigger
                    id="devops-4-rule-placement"
                    aria-invalid={fieldState.invalid}
                    className="w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent align="start" alignItemWithTrigger={false}>
                    <SelectGroup>
                      {PLACEMENT_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
        )}
      </FieldGroup>

      <Controller
        name="enabled"
        control={form.control}
        render={({ field, fieldState }) => (
          <Field orientation="horizontal" data-invalid={fieldState.invalid}>
            <FieldContent>
              <FieldLabel htmlFor="devops-4-rule-enabled">Enabled</FieldLabel>
              <FieldDescription className="text-xs">
                A disabled rule keeps its place but meets nothing
              </FieldDescription>
            </FieldContent>
            <Switch
              id="devops-4-rule-enabled"
              name={field.name}
              checked={field.value}
              onCheckedChange={field.onChange}
              aria-invalid={fieldState.invalid}
            />
          </Field>
        )}
      />

      <MatchPreview
        matched={matched}
        total={recent.length}
        complete={complete}
      />
    </FieldGroup>
  )

  return (
    <>
      <RuleBand rule={editing ? rule : null} rules={rules} now={now} />

      {editing ? (
        <RuleTabs
          rulePanel={fields}
          matchesPanel={
            <MatchesTab
              rule={rule}
              log={log}
              now={now}
              onShowInLog={() => actions.showMatches(rule.id)}
            />
          }
        />
      ) : (
        <div className="no-scrollbar min-h-0 flex-1 scroll-fade-y scroll-py-10 overflow-y-auto">
          <div className="px-5 py-5">{fields}</div>
        </div>
      )}

      <div className={SHEET_FOOTER}>
        {editing ? (
          <Button
            type="button"
            variant="destructive"
            onClick={(event) =>
              actions.requestDeleteRules([rule.id], event.currentTarget)
            }
          >
            {UI_ICONS.trash}
            Delete
          </Button>
        ) : (
          <span
            aria-live="polite"
            className="min-w-0 truncate text-xs text-muted-foreground tabular-nums"
          >
            {complete
              ? `Meets ${plural(matched.length, "recent action")}`
              : "No conditions yet"}
          </span>
        )}
        <div className="ms-auto flex items-center gap-2">
          {onBack ? (
            <Button type="button" variant="outline" onClick={onBack}>
              Cancel
            </Button>
          ) : (
            <SheetClose render={<Button type="button" variant="outline" />}>
              Cancel
            </SheetClose>
          )}
          <Button type="button" disabled={editing && !isDirty} onClick={submit}>
            {editing ? UI_ICONS.check : UI_ICONS.plus}
            {editing ? "Save Rule" : "Create Rule"}
          </Button>
        </div>
      </div>
    </>
  )
}

export function RuleSheet({
  sheet,
  rule,
  open,
  onOpenChange,
  onSheetChange,
  rules,
  recent,
  log,
  now,
  actions,
  returnFocusRef,
}: {
  sheet: RuleSheetState
  /** The rule viewed or edited; null while creating or once it is deleted. */
  rule: Rule | null
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The view asks for its form, and the form for its view back. */
  onSheetChange: (sheet: RuleSheetState) => void
  rules: Rule[]
  recent: FirewallRequest[]
  log: LogEntry[]
  now: number
  actions: FirewallActions
  returnFocusRef: RefObject<HTMLElement | null>
}) {
  const popupRef = useRef<HTMLDivElement>(null)
  const editRef = useRef<HTMLButtonElement>(null)
  // Holds the last rule so the exit animation keeps its content after a delete.
  const [shown, setShown] = useState(rule)
  if (rule && rule !== shown) setShown(rule)
  const current = sheet.mode === "create" ? null : (rule ?? shown)

  // The view and its form replace each other inside an open sheet, and the
  // button that was pressed goes with them: focus follows, onto Name going
  // in and onto Edit Rule coming back, never to the page.
  const mode = sheet.mode
  const previous = useRef({ mode, open })
  useEffect(() => {
    const was = previous.current
    previous.current = { mode, open }
    if (!open || !was.open || was.mode === mode) return
    if (mode === "view") editRef.current?.focus()
    else popupRef.current?.querySelector<HTMLElement>(`#${NAME_ID}`)?.focus()
  }, [mode, open])

  const key = `${sheet.mode}-${sheet.ruleId ?? "new"}-${sheet.session}`

  return (
    // Mounted closed and driven by a boolean, so the first open animates.
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        ref={popupRef}
        side="right"
        showCloseButton={false}
        // Create lands on Name; a view or an edit focuses the panel, so no
        // tooltip pops.
        initialFocus={() =>
          (sheet.mode === "create"
            ? popupRef.current?.querySelector<HTMLElement>(`#${NAME_ID}`)
            : popupRef.current) ?? true
        }
        finalFocus={() => {
          const node = returnFocusRef.current
          return node?.isConnected ? node : true
        }}
        className={cn(SHEET_SHELL, FIELD_LABEL_LINE)}
      >
        {sheet.mode === "view" && current ? (
          <RuleView
            key={key}
            rule={current}
            rules={rules}
            log={log}
            now={now}
            actions={actions}
            editRef={editRef}
            onEdit={() =>
              onSheetChange({ ...sheet, mode: "edit", fromView: true })
            }
          />
        ) : (
          <RuleForm
            key={key}
            sheet={sheet}
            rule={current}
            rules={rules}
            recent={recent}
            log={log}
            now={now}
            actions={actions}
            onClose={() => onOpenChange(false)}
            onBack={
              sheet.fromView
                ? () =>
                    onSheetChange({ ...sheet, mode: "view", fromView: false })
                : undefined
            }
          />
        )}
      </SheetContent>
    </Sheet>
  )
}
