"use client"
// useTable 实例与 React Compiler 不兼容（同日报页）。
"use no memo"

import { useMemo, useRef, useState, type ReactNode } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { FileText, XIcon } from "lucide-react"
import { cn } from "cn"
import {
  Controller,
  useForm,
  type FieldError as FormFieldError,
  type FieldErrors,
} from "react-hook-form"
import type * as z from "zod"

import { Badge } from "@/components/reui/badge"
import { DataGrid, dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import type { ColumnDef } from "@tanstack/react-table"
import { useTable } from "@tanstack/react-table"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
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

import {
  DERIVED,
  derivedDraftOf,
  derivedLineRules,
  draftOf,
  isDerivedId,
  isParentId,
  lineFormSchema,
  ownLineRules,
  parentMeta,
  parentOf,
  PARENTS,
  planText,
  type LineDraft,
  type LineRules,
} from "./book"
import {
  FINANCE_MONTHS,
  formatFinanceCurrency,
  type IFinanceLine,
  type LineBook,
} from "./data"

/**
 * A line's sheet: its year read out (view), its name and plan (edit), or a
 * new line's (create). Margin's house sheet, as the P&L's line sheet: a panel
 * floating 16px in at 31rem, a header band, a scrolling body of dense frames
 * and a footer of actions. data-grid-expansion-2 has no sheet of its own.
 */

export type LineSheetState =
  | { mode: "view"; id: string }
  /** `fromView`: Cancel goes back to the read; from the row it closes. */
  | { mode: "edit"; id: string; fromView: boolean }
  /** New Line: the form with no line behind it. */
  | { mode: "create" }

// The installed sheet places a right sheet under `data-[side=right]:`, which
// outranks plain utilities, so the inset, height and width are restated there.
const SHEET_SHELL =
  "left-auto flex flex-col gap-0 overflow-hidden rounded-xl p-0 outline-none data-[side=right]:inset-y-4 data-[side=right]:right-4 data-[side=right]:h-[calc(100svh-2rem)] data-[side=right]:w-[min(31rem,calc(100vw-2rem))] data-[side=right]:sm:max-w-none"
const HEADER_BAND = "flex shrink-0 flex-col gap-1.5 border-b px-5 py-3.5"
const SHEET_BODY = "scroll-fade-y no-scrollbar min-h-0 flex-1 overflow-y-auto"
const SHEET_FOOTER =
  "flex shrink-0 items-center gap-2 border-t bg-muted px-5 py-3"
const ID = "cash-line"

const RANGE_CAPTION = `${FINANCE_MONTHS[0].label} to ${FINANCE_MONTHS[FINANCE_MONTHS.length - 1].label}`

function CloseButton() {
  return (
    <SheetClose
      render={
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="关闭"
        />
      }
    >
      <XIcon aria-hidden="true" />
    </SheetClose>
  )
}

/** A secondary frame: dense like the grid's own, one spacing step tighter. */
function FramedSection({
  title,
  hint,
  flush = false,
  children,
}: {
  title: string
  hint: string
  flush?: boolean
  children: ReactNode
}) {
  return (
    <Frame dense spacing="sm" className="min-w-0">
      <FrameHeader>
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile size="sm" aria-hidden="true">
            <FileText />
          </IconTile>
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>{title}</FrameTitle>
            <FrameDescription className="text-xs">{hint}</FrameDescription>
          </div>
        </div>
      </FrameHeader>
      <FramePanel className={flush ? "p-0" : undefined}>{children}</FramePanel>
    </Frame>
  )
}

const VARIANCE_TONE = (value: number) =>
  value > 0
    ? "text-emerald-600"
    : value < 0
      ? "text-rose-600"
      : "text-muted-foreground"

function totalsOf(line: IFinanceLine) {
  return FINANCE_MONTHS.reduce(
    (sum, month) => ({
      actual: sum.actual + line.values[month.key].actual,
      plan: sum.plan + line.values[month.key].plan,
    }),
    { actual: 0, plan: 0 }
  )
}

/** "+4%" against plan, or nothing where there was no plan. */
function variancePercent(actual: number, plan: number) {
  if (plan === 0) return null
  const percent = ((actual - plan) / Math.abs(plan)) * 100
  const rounded = Math.abs(percent).toFixed(0)
  if (rounded === "0") return "0%"
  return `${percent > 0 ? "+" : "−"}${rounded}%`
}

/** Balances, not flows: a year of them is a start and an end, not a sum. */
const BALANCE_LINES = new Set(["opening-cash-balance"])

/** What a worked-out line is made of, by its id: the lines that edit. */
function sourcesOf(book: LineBook, id: string): IFinanceLine[] | null {
  switch (id) {
    case "collections":
      return book.income
    case "operating-outflows":
      return book.expenses
    case "operating-cash-movement":
      return [...book.income, ...book.expenses]
    case "treasury-income":
      return book.funding
    default:
      return null
  }
}

function YearFacts({ line }: { line: IFinanceLine }) {
  let facts: [string, number, string, string | null][]
  if (BALANCE_LINES.has(line.id)) {
    const first = FINANCE_MONTHS[0]
    const last = FINANCE_MONTHS[FINANCE_MONTHS.length - 1]
    const start = line.values[first.key].actual
    const end = line.values[last.key].actual
    facts = [
      [first.label, start, "", null],
      [last.label, end, "", null],
      ["变动", end - start, VARIANCE_TONE(end - start), null],
    ]
  } else {
    const totals = totalsOf(line)
    const variance = totals.actual - totals.plan
    facts = [
      ["实际", totals.actual, "", null],
      ["计划", totals.plan, "", null],
      [
        "差异",
        variance,
        VARIANCE_TONE(variance),
        variancePercent(totals.actual, totals.plan),
      ],
    ]
  }
  return (
    <dl className="grid grid-cols-3 gap-3">
      {facts.map(([label, value, tone, percent]) => (
        <div key={label} className="flex min-w-0 flex-col gap-1">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd
            className={cn("truncate text-sm font-semibold tabular-nums", tone)}
          >
            {formatFinanceCurrency(value)}
            {percent ? (
              <span className="ms-1.5 text-xs font-normal">{percent}</span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function LineView({
  line,
  group,
  owned,
  sources,
  onEdit,
  onOpenLine,
}: {
  line: IFinanceLine
  /** The line it sits under: Income, Expenses, Treasury, Cash or Operating Flow. */
  group: string
  /** A line under Income, Expenses or Treasury; else a worked-out one,
   *  which edits too, through its sources. */
  owned: boolean
  /** A worked-out line's sources, each opening its own sheet; null else. */
  sources: IFinanceLine[] | null
  onEdit: () => void
  onOpenLine: (id: string) => void
}) {
  const balance = BALANCE_LINES.has(line.id)

  return (
    <>
      <div className={HEADER_BAND}>
        <div className="flex h-7 items-center justify-between gap-2">
          <SheetTitle className="min-w-0 truncate">{line.label}</SheetTitle>
          <CloseButton />
        </div>
        <SheetDescription className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{group}</Badge>
          <span className="tabular-nums">{RANGE_CAPTION}</span>
        </SheetDescription>
      </div>

      <div className={SHEET_BODY}>
        <div className="flex flex-col gap-4 p-4">
          <FramedSection
            title="年度"
            hint={
              owned
                ? "实际数已入账，计划可由您设定。"
                : balance
                  ? "每月月初可用现金：即上月期末余额。"
                  : "计算项：此处修改会同步影响其来源明细。"
            }
          >
            <YearFacts line={line} />
          </FramedSection>

          {sources ? (
            <FramedSection
              title="来源明细"
              hint="打开明细可查看或编辑其计划。"
              flush
            >
              <ul className="flex flex-col">
                {sources.map((source) => (
                  <li key={source.id} className="border-b last:border-b-0">
                    <Button
                      variant="ghost"
                      type="button"
                      onClick={() => onOpenLine(source.id)}
                      className="flex h-auto w-full shrink items-center justify-between gap-3 rounded-none border-0 bg-transparent px-3 py-2 text-left text-sm font-normal whitespace-normal transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-0 active:not-aria-[haspopup]:translate-y-0"
                    >
                      <span className="min-w-0 truncate">{source.label}</span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {formatFinanceCurrency(totalsOf(source).actual)}
                      </span>
                    </Button>
                  </li>
                ))}
              </ul>
            </FramedSection>
          ) : null}

          <FramedSection
            title="月度"
            hint="各月实际数与计划数对比。"
            flush
          >
            <MonthsDataGrid line={line} />
          </FramedSection>
        </div>
      </div>

      <div className={SHEET_FOOTER}>
        <SheetClose
          render={
            <Button type="button" variant="outline" className="ms-auto" />
          }
        >
          完成
        </SheetClose>
        <Button type="button" onClick={onEdit}>
          编辑明细
        </Button>
      </div>
    </>
  )
}

/** What a form edits and how: a line's own, a new line, or a worked-out
 *  line, whose plan is shared across its sources. */
interface FormSpec {
  title: string
  description: string
  /** Null on New Line. */
  start: { label: string; plan: number[] } | null
  /** New Line picks a parent; an edit keeps the line's. */
  pickParent: boolean
  /** Booked cash: the plan shows and does not edit. */
  planLocked: boolean
  planHint: string
  /** The name and plan rules the form's schema is built from. */
  rules: LineRules
  submit: string
}

type LineFormSchema = ReturnType<typeof lineFormSchema>
type LineFormValues = z.input<LineFormSchema>

/** One field per month, `plan.0` to `plan.11`, in FINANCE_MONTHS order. */
const PLAN_FIELDS = FINANCE_MONTHS.map((_, index) => `plan.${index}` as const)
const PLAN_ERROR = `${ID}-plan-error`

/** The plan's errors: each refused month's, and the plan's own (root) where
 *  it is refused whole. */
type PlanErrors = FieldErrors<LineFormValues>["plan"] & {
  root?: FormFieldError
}

/** The one message the months show under them: the plan's own, else the
 *  first refused month's. */
function planMessage(errors: PlanErrors | undefined) {
  return (
    errors?.root?.message ??
    FINANCE_MONTHS.map((_, index) => errors?.[index]?.message).find(Boolean)
  )
}

function LineForm({
  spec,
  onSave,
  onCancel,
}: {
  spec: FormSpec
  onSave: (draft: LineDraft) => void
  /** Back to the view on an edit begun there; else the sheet closes. */
  onCancel: (() => void) | null
}) {
  const { start } = spec
  // React Hook Form with the schema's resolver, shadcn's form pattern: it
  // validates on submit and then on every change, and moves focus to the
  // first field it refuses.
  const form = useForm<LineFormValues, unknown, LineDraft>({
    resolver: zodResolver(lineFormSchema(spec.rules)),
    defaultValues: {
      label: start?.label ?? "",
      parent: "expenses",
      plan: start ? start.plan.map(planText) : FINANCE_MONTHS.map(() => ""),
    },
  })
  const [every, setEvery] = useState("")
  const planError = planMessage(form.formState.errors.plan)

  const submit = form.handleSubmit(onSave, (errors) => {
    // A plan refused whole marks no month, so its first month takes the
    // focus; a refused name, above it, takes it after this.
    if ((errors.plan as PlanErrors | undefined)?.root)
      form.setFocus(PLAN_FIELDS[0])
  })

  const applyEvery = () => {
    for (const name of PLAN_FIELDS)
      form.setValue(name, every, { shouldDirty: true })
    // After a first submit, the messages follow every change.
    if (form.formState.isSubmitted) void form.trigger()
  }

  return (
    <>
      <div className={HEADER_BAND}>
        <div className="flex h-7 items-center justify-between gap-2">
          <SheetTitle className="min-w-0 truncate">{spec.title}</SheetTitle>
          <CloseButton />
        </div>
        <SheetDescription>{spec.description}</SheetDescription>
      </div>

      <form
        noValidate
        onSubmit={submit}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className={SHEET_BODY}>
          <div className="flex flex-col gap-4 p-4">
            <FramedSection title="明细" hint="名称及所属分类。">
              <FieldGroup className="gap-5">
                <Controller
                  name="label"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={`${ID}-name`}>名称</FieldLabel>
                      <Input
                        {...field}
                        id={`${ID}-name`}
                        placeholder="例如：供应商"
                        autoComplete="off"
                        aria-invalid={fieldState.invalid}
                      />
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />
                {spec.pickParent ? (
                  <Controller
                    name="parent"
                    control={form.control}
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor={`${ID}-section`}>所属分类</FieldLabel>
                        <Select
                          name={field.name}
                          value={field.value}
                          items={PARENTS.map((item) => ({
                            value: item.id,
                            label: item.label,
                          }))}
                          onValueChange={(next) => {
                            if (isParentId(next)) field.onChange(next)
                          }}
                        >
                          <SelectTrigger
                            ref={field.ref}
                            id={`${ID}-section`}
                            aria-invalid={fieldState.invalid}
                            className="w-full"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent
                            align="start"
                            alignItemWithTrigger={false}
                          >
                            <SelectGroup>
                              <SelectLabel>分类</SelectLabel>
                              {PARENTS.map((item) => (
                                <SelectItem key={item.id} value={item.id}>
                                  {item.label}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                        {fieldState.invalid ? (
                          <FieldError errors={[fieldState.error]} />
                        ) : (
                          <FieldDescription>
                            {parentMeta(field.value).spend
                              ? "支出类：填正数，按现金流出显示。"
                              : "收入类：支出前的现金流入。"}
                          </FieldDescription>
                        )}
                      </Field>
                    )}
                  />
                ) : null}
              </FieldGroup>
            </FramedSection>

            <FramedSection title="计划" hint={spec.planHint}>
              <FieldGroup className="gap-5">
                {spec.planLocked ? null : (
                  // A helper, not a field: Apply writes it to every month,
                  // and the months are what the form checks.
                  <Field>
                    <FieldLabel htmlFor={`${ID}-every`}>每月</FieldLabel>
                    <InputGroup>
                      <InputGroupAddon>$</InputGroupAddon>
                      <InputGroupInput
                        id={`${ID}-every`}
                        inputMode="decimal"
                        value={every}
                        placeholder="例如 12.5"
                        autoComplete="off"
                        className="tabular-nums"
                        onChange={(event) => setEvery(event.target.value)}
                      />
                      <InputGroupAddon align="inline-end">
                        K
                        <InputGroupButton
                          size="xs"
                          variant="secondary"
                          disabled={every.trim() === ""}
                          onClick={applyEvery}
                        >
                          应用
                        </InputGroupButton>
                      </InputGroupAddon>
                    </InputGroup>
                  </Field>
                )}
                <div
                  role="group"
                  aria-label="按月计划"
                  aria-describedby={planError ? PLAN_ERROR : undefined}
                  className="grid grid-cols-3 gap-3"
                >
                  {FINANCE_MONTHS.map((month, index) => (
                    <Controller
                      key={month.key}
                      name={PLAN_FIELDS[index]}
                      control={form.control}
                      // A plan is checked whole: one month's change can
                      // settle another's message, or the plan's own.
                      rules={{ deps: PLAN_FIELDS }}
                      render={({ field, fieldState }) => (
                        <Field data-invalid={fieldState.invalid}>
                          <FieldLabel htmlFor={`${ID}-${month.key}`}>
                            {month.label}
                          </FieldLabel>
                          <InputGroup>
                            <InputGroupAddon>$</InputGroupAddon>
                            <InputGroupInput
                              {...field}
                              id={`${ID}-${month.key}`}
                              inputMode="decimal"
                              autoComplete="off"
                              disabled={spec.planLocked}
                              aria-invalid={fieldState.invalid}
                              aria-describedby={
                                fieldState.invalid ? PLAN_ERROR : undefined
                              }
                              className="tabular-nums"
                            />
                            <InputGroupAddon align="inline-end">
                              K
                            </InputGroupAddon>
                          </InputGroup>
                        </Field>
                      )}
                    />
                  ))}
                </div>
                {planError ? (
                  <FieldError id={PLAN_ERROR}>{planError}</FieldError>
                ) : null}
              </FieldGroup>
            </FramedSection>
          </div>
        </div>

        <div className={SHEET_FOOTER}>
          {onCancel ? (
            <Button
              type="button"
              variant="outline"
              className="ms-auto"
              onClick={onCancel}
            >
              取消
            </Button>
          ) : (
            <SheetClose
              render={
                <Button type="button" variant="outline" className="ms-auto" />
              }
            >
              取消
            </SheetClose>
          )}
          <Button type="submit">{spec.submit}</Button>
        </div>
      </form>
    </>
  )
}

/** The form for an edit: a line's own, or a worked-out line's. */
function editSpec(
  book: LineBook,
  lines: IFinanceLine[],
  id: string
): FormSpec | null {
  const own = draftOf(book, id)
  if (own)
    return {
      title: "编辑明细",
      description: `${own.label}，属于${parentMeta(own.parent).label}`,
      start: own,
      pickParent: false,
      planLocked: false,
      planHint: "单位：千美元；实际数已入账不可修改。",
      rules: ownLineRules(book, id),
      submit: "保存明细",
    }
  if (!isDerivedId(id)) return null
  const shown = findShown(lines, id)
  const meta = DERIVED[id]
  return {
    title: "编辑明细",
    description: `${shown?.line.label ?? id}，属于${shown?.group ?? "现金"}`,
    start: derivedDraftOf(lines, id),
    pickParent: false,
    planLocked: meta.sources === null,
    planHint: meta.hint,
    rules: derivedLineRules(book, lines, id),
    submit: "保存明细",
  }
}

/** A line the grid shows under a worked-out parent, for the read. */
function findShown(lines: IFinanceLine[], id: string) {
  for (const parent of lines) {
    const child = parent.children?.find((line) => line.id === id)
    if (child) return { line: child, group: parent.label }
  }
  return null
}

export function LineSheet({
  state,
  open,
  book,
  lines,
  onOpenChange,
  onEdit,
  onCancelEdit,
  onOpenLine,
  onSave,
  finalFocus,
}: {
  /** Kept while the sheet animates out, so its copy holds. */
  state: LineSheetState | null
  open: boolean
  book: LineBook
  /** The grid's lines as built from `book`, for worked-out lines' reads. */
  lines: IFinanceLine[]
  onOpenChange: (open: boolean) => void
  onEdit: (id: string) => void
  onCancelEdit: (id: string) => void
  /** Opens another line's read, from a worked-out line's sources. */
  onOpenLine: (id: string) => void
  onSave: (draft: LineDraft, id: string | null) => void
  finalFocus: () => HTMLElement | boolean
}) {
  const popupRef = useRef<HTMLDivElement>(null)

  let body: ReactNode = <SheetTitle className="sr-only">明细</SheetTitle>
  if (state?.mode === "view") {
    const shown = findShown(lines, state.id)
    if (shown)
      body = (
        <LineView
          key={state.id}
          line={shown.line}
          group={shown.group}
          owned={parentOf(book, state.id) !== null}
          sources={sourcesOf(book, state.id)}
          onEdit={() => onEdit(state.id)}
          onOpenLine={onOpenLine}
        />
      )
  } else if (state?.mode === "edit") {
    const spec = editSpec(book, lines, state.id)
    if (spec)
      body = (
        <LineForm
          key={`edit-${state.id}`}
          spec={spec}
          onSave={(draft) => onSave(draft, state.id)}
          onCancel={state.fromView ? () => onCancelEdit(state.id) : null}
        />
      )
  } else if (state?.mode === "create") {
    body = (
      <LineForm
        key="create"
        spec={{
          title: "新建明细",
          description: "新建计划明细，实际数从 $0 开始。",
          start: null,
          pickParent: true,
          planLocked: false,
          planHint: "单位：千美元；实际数已入账不可修改。",
          rules: ownLineRules(book, null),
          submit: "添加明细",
        }}
        onSave={(draft) => onSave(draft, null)}
        onCancel={null}
      />
    )
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        ref={popupRef}
        side="right"
        showCloseButton={false}
        initialFocus={() =>
          popupRef.current?.querySelector<HTMLElement>(`#${ID}-name`) ?? true
        }
        finalFocus={finalFocus}
        className={SHEET_SHELL}
      >
        {body}
      </SheetContent>
    </Sheet>
  )
}

/** Months' actual vs plan, rendered with the project's official DataGrid. */
function MonthsDataGrid({ line }: { line: IFinanceLine }) {
  const rows = useMemo(
    () =>
      FINANCE_MONTHS.map((month) => {
        const point = line.values[month.key]
        return {
          key: month.key,
          label: month.label,
          actual: point.actual,
          plan: point.plan,
          gap: point.actual - point.plan,
          variance: variancePercent(point.actual, point.plan),
        }
      }),
    [line]
  )

  const right = () => ({
    enableSorting: false,
    size: 104,
    meta: { headerClassName: "text-right!", cellClassName: "text-right" },
  })

  const columns = useMemo<ColumnDef<DataGridFeatures, (typeof rows)[number]>[]>(
    () => [
      {
        id: "month",
        header: ({ column }) => <DataGridColumnHeader title="月份" column={column} />,
        accessorFn: (row) => row.label,
        cell: ({ row }) => (
          <span className="text-muted-foreground font-normal">{row.original.label}</span>
        ),
        enableSorting: false,
        size: 128,
      },
      {
        id: "actual",
        header: ({ column }) => (
          <DataGridColumnHeader title="实际" column={column} className="w-full justify-end text-right" />
        ),
        accessorFn: (row) => row.actual,
        cell: ({ row }) => <span className="tabular-nums">{formatFinanceCurrency(row.original.actual)}</span>,
        ...right(),
      },
      {
        id: "plan",
        header: ({ column }) => (
          <DataGridColumnHeader title="计划" column={column} className="w-full justify-end text-right" />
        ),
        accessorFn: (row) => row.plan,
        cell: ({ row }) => <span className="tabular-nums">{formatFinanceCurrency(row.original.plan)}</span>,
        ...right(),
      },
      {
        id: "variance",
        header: ({ column }) => (
          <DataGridColumnHeader title="差异" column={column} className="w-full justify-end text-right" />
        ),
        accessorFn: (row) => row.variance ?? 0,
        cell: ({ row }) => (
          <span className={cn("tabular-nums", VARIANCE_TONE(row.original.gap))}>
            {row.original.variance ?? "—"}
          </span>
        ),
        ...right(),
      },
    ],
    []
  )

  const table = useTable({
    features: dataGridFeatures,
    data: rows,
    columns,
    getRowId: (row) => row.key,
  })

  return (
    <DataGrid
      table={table}
      recordCount={rows.length}
      emptyMessage="没有月份数据。"
      tableLayout={{ dense: true, headerSticky: false }}
    >
      <DataGridScrollArea>
        <DataGridTable />
      </DataGridScrollArea>
    </DataGrid>
  )
}
