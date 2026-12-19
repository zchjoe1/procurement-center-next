import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { cn } from "cn"
import { Controller, useForm, useWatch } from "react-hook-form"
import type * as z from "zod"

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
  InputGroupInput,
} from "@/components/ui/input-group"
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

import { BASIS_OPTIONS, FIRST_YEAR, INCOME_BASIS_OPTIONS } from "./data"
import { formatAmount, formatPercent } from "./format"
import { isRateLine, lineFormSchema } from "./form-schemas"
import { UI_ICONS } from "./icons"
import { RemoveLineDialog } from "./remove-line-dialog"
import {
  isListTarget,
  SECTION_TOTAL,
  type GridRow,
  type SectionId,
} from "./rows"
import { INPUT_TONE } from "./value-faces"

/**
 * A floating panel inset from the viewport, the house sheet. The inset, the
 * height and the width are the block's own values, restated under
 * `data-[side=right]:`: Mira's Sheet sets its side's edge, height and width
 * under that variant, which outranks plain utilities, so without it the sheet
 * sits flush with the edge at 24rem (features/budgets does the same).
 */
const SHEET_SHELL =
  "left-auto flex flex-col gap-0 overflow-hidden rounded-xl p-0 outline-none data-[side=right]:inset-y-4 data-[side=right]:right-4 data-[side=right]:h-[calc(100svh-2rem)] data-[side=right]:w-[min(28rem,calc(100vw-2rem))] data-[side=right]:sm:max-w-none"
const SHEET_HEADER = "flex shrink-0 flex-col border-b px-5 py-3.5"
const SHEET_FOOTER =
  "bg-muted flex shrink-0 items-center gap-2 border-t px-5 py-3"
const SHEET_BODY = "scroll-fade-y no-scrollbar min-h-0 flex-1 overflow-y-auto"
const ID = "dga7-line"
const FIRST_FIELD = `#${ID}-name:not(:disabled), #${ID}-amount`
const CLOSE = '[data-slot="sheet-close"]'

export type LineSheetState =
  /** A line read, not edited; the row is the one the view opened on. */
  | { mode: "view"; row: GridRow }
  /** `pick` adds the Section field: New Line has no section row behind it. */
  | { mode: "create"; section: SectionId; pick?: boolean }
  /** `fromView` sends Save and Cancel back to the line's view. */
  | { mode: "edit"; row: GridRow; fromView?: boolean }

export interface LineValues {
  label: string
  basis: string | null
  /** A dollar amount, or a fraction for percent inputs. */
  amount: number
  /** The section a new line joins, picked or the one its form opened on. */
  section: SectionId
}

/** The form as typed: the amount is text until the schema reads it. */
type LineFormValues = z.input<ReturnType<typeof lineFormSchema>>

const SECTION_NAME: Record<SectionId, string> = {
  growth: "Growth Rates",
  revenue: "Revenues",
  expense: "Expenses",
  noi: "EBITDA",
  cash: "Cash Flow",
  returns: "Returns",
}

const SECTION_NOUN: Record<SectionId, string> = {
  growth: "Growth",
  revenue: "Revenue",
  expense: "Expense",
  noi: "EBITDA",
  cash: "Cash Flow",
  returns: "Return",
}

/** A new line's basis until one is picked: the block's defaults. */
const defaultBasis = (section: SectionId) =>
  section === "expense" ? "annual" : "monthly"

function amountCopy(
  basis: string | null,
  row: GridRow | null,
  section: SectionId
) {
  if (row?.input?.kind === "growth")
    return { label: "Yearly Rate", hint: "Applied from year two." }
  if (row?.input?.kind === "vacancy")
    return { label: "Churn Rate", hint: "Share of gross subscriptions lost." }
  if (basis === "rent")
    return {
      label: "Share of Subscriptions",
      hint: "Of net subscriptions, every year.",
    }
  if (section === "cash" || section === "returns")
    return {
      label: basis === "annual" ? "Annual Amount" : "Monthly Amount",
      hint: "Same sum every year; negative subtracts.",
    }
  if (basis === "annual")
    return {
      label: "Annual Amount",
      hint:
        section === "expense"
          ? "Grows with expense growth."
          : "Grows with revenue growth.",
    }
  return { label: "Monthly Amount", hint: "Times twelve for year one." }
}

function initialValues(
  state: Exclude<LineSheetState, { mode: "view" }>
): LineFormValues {
  if (state.mode === "create") {
    return {
      section: state.section,
      label: "",
      basis: defaultBasis(state.section),
      amount: "",
    }
  }
  const { row } = state
  const value = row.monthly ?? 0
  return {
    section: row.section,
    label: row.label,
    basis: row.expenseBasis ?? row.incomeBasis ?? null,
    amount:
      row.monthlyUnit === "percent"
        ? String(Number((value * 100).toFixed(2)))
        : String(Math.round(value)),
  }
}

/** The sheet's top band: a title, Close, then one line under them. The
 *  title is the sheet's own 14px medium, as the Dashboard's sheets set it
 *  (2026-11-17, standard type); the block set it at 18px. */
function SheetHead({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <div className={SHEET_HEADER}>
      <div className="flex items-center justify-between gap-2">
        <SheetTitle className="min-w-0 truncate">{title}</SheetTitle>
        <SheetClose
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Close"
            />
          }
        >
          {UI_ICONS.close}
        </SheetClose>
      </div>
      <SheetDescription className="mt-1">{description}</SheetDescription>
    </div>
  )
}

/** One dense Frame of the sheet's body. */
function SheetSection({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <Frame dense spacing="sm" className="min-w-0">
      <FrameHeader>
        <FrameTitle>{title}</FrameTitle>
        <FrameDescription className="text-xs">{description}</FrameDescription>
      </FrameHeader>
      <FramePanel>{children}</FramePanel>
    </Frame>
  )
}

// ── View: a line read, with Edit and Remove under it ──

const formatValue = (value: number, unit: GridRow["unit"]) =>
  unit === "percent" ? formatPercent(value) : formatAmount(value)

/** The name of the basis a line reads by, as its Basis cell shows it. */
function basisLabel(row: GridRow) {
  if (row.basis) return row.basis
  const value = row.expenseBasis ?? row.incomeBasis
  if (value) {
    const options = row.expenseBasis ? BASIS_OPTIONS : INCOME_BASIS_OPTIONS
    return options.find((option) => option.value === value)?.label ?? null
  }
  return row.loanTerm === undefined ? null : `${row.loanTerm} yr Loan`
}

/** Sections whose lines add up to a total a line is a share of. */
const SHARED: Partial<Record<SectionId, true>> = {
  revenue: true,
  expense: true,
}

// The year takes what "Year 10 FY 2036" needs on one line; the figures share
// the rest.
const YEARS_GRID =
  "grid grid-cols-[max-content_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 gap-y-2"
const YEARS_HEAD = "text-xs text-muted-foreground"

function LineView({
  row,
  total,
  editRef,
  onEdit,
  onRemove,
}: {
  row: GridRow
  /** The section's own row, for each year's share of its total. */
  total: GridRow | null
  editRef: RefObject<HTMLButtonElement | null>
  onEdit: () => void
  onRemove: () => void
}) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  // A confirm closes the sheet as well, so the dialog leaves focus to it;
  // Cancel hands it back to Remove Line.
  const confirmedRef = useRef(false)
  const editable = Boolean(row.input)
  const removable = isListTarget(row.input)
  const sectionTotal = SECTION_TOTAL[row.section]
  const copy = amountCopy(
    row.expenseBasis ?? row.incomeBasis ?? null,
    row,
    row.section
  )
  const basis = basisLabel(row)
  const share =
    total && SHARED[row.section] && row.unit === "amount" ? total : null

  const facts: [string, ReactNode][] = [["Section", SECTION_NAME[row.section]]]
  if (editable && sectionTotal) facts.push(["Counts Toward", sectionTotal])
  if (basis) facts.push(["Basis", basis])
  if (row.monthly !== null)
    facts.push([
      editable ? copy.label : "Monthly",
      // Blue, as in the grid: a figure you can change.
      <span key="amount" className={editable ? INPUT_TONE : undefined}>
        {formatValue(row.monthly, row.monthlyUnit)}
      </span>,
    ])
  facts.push([
    "Source",
    row.custom ? "Added line" : editable ? "Input" : "Calculated",
  ])

  return (
    <>
      <SheetHead
        title={row.label}
        description={
          editable && sectionTotal
            ? `In the ${SECTION_NAME[row.section]} section; counts toward ${sectionTotal}.`
            : `In the ${SECTION_NAME[row.section]} section.`
        }
      />

      <div className={SHEET_BODY}>
        <div className="flex flex-col gap-3 p-4">
          <SheetSection
            title="Line"
            description={
              editable ? copy.hint : "Worked out from the lines around it."
            }
          >
            <dl className="grid min-w-0 grid-cols-[8.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
              {facts.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 truncate tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </SheetSection>

          <SheetSection
            title="By Year"
            description={
              share && sectionTotal
                ? `Each year, and its share of ${sectionTotal}.`
                : "Each year of the horizon."
            }
          >
            <div role="table" aria-label="By year" className={YEARS_GRID}>
              <div role="row" className="contents">
                <span role="columnheader" className={YEARS_HEAD}>
                  Year
                </span>
                <span
                  role="columnheader"
                  className={cn(YEARS_HEAD, "text-right")}
                >
                  {row.unit === "percent" ? "Rate" : "Amount"}
                </span>
                <span
                  role="columnheader"
                  className={cn(YEARS_HEAD, "text-right")}
                >
                  {share ? "Share" : null}
                </span>
              </div>
              {row.years.map((value, year) => {
                const whole = share?.years[year]

                return (
                  <div key={year} role="row" className="contents">
                    <span
                      role="rowheader"
                      // The two parts sit apart by a gap, not a space.
                      aria-label={`Year ${year + 1}, FY ${FIRST_YEAR + year}`}
                      className="flex items-baseline gap-1.5 text-sm whitespace-nowrap"
                    >
                      Year {year + 1}
                      <span className="text-xs text-muted-foreground tabular-nums">
                        FY {FIRST_YEAR + year}
                      </span>
                    </span>
                    <span
                      role="cell"
                      className={cn(
                        "text-right text-sm font-medium tabular-nums",
                        row.signed &&
                          Math.round(value) < 0 &&
                          "text-destructive"
                      )}
                    >
                      {formatValue(value, row.unit)}
                    </span>
                    <span
                      role="cell"
                      className="text-right text-sm text-muted-foreground tabular-nums"
                    >
                      {whole ? formatPercent(value / whole) : null}
                    </span>
                  </div>
                )
              })}
            </div>
          </SheetSection>
        </div>
      </div>

      {/* Edit first, the destructive action apart; a calculated line has neither. */}
      {editable && (
        <div className={SHEET_FOOTER}>
          <Button
            ref={editRef}
            type="button"
            variant="outline"
            onClick={onEdit}
          >
            {UI_ICONS.edit}
            Edit Line
          </Button>
          {removable && (
            <Button
              type="button"
              variant="destructive"
              className="ms-auto"
              aria-haspopup="dialog"
              onClick={() => {
                confirmedRef.current = false
                setConfirmOpen(true)
              }}
            >
              {UI_ICONS.trash}
              Remove Line
            </Button>
          )}
        </div>
      )}

      <RemoveLineDialog
        label={row.label}
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onConfirm={() => {
          confirmedRef.current = true
          setConfirmOpen(false)
          onRemove()
        }}
        finalFocus={() => !confirmedRef.current}
      />
    </>
  )
}

// ── Form: a new line or a saved one ──

function LineForm({
  state,
  sections,
  onSave,
  onCancel,
}: {
  state: Exclude<LineSheetState, { mode: "view" }>
  /** The sections a new line may join, for New Line's picker. */
  sections: SectionId[]
  onSave: (values: LineValues) => void
  /** Set when the form came from the view: Cancel goes back there. */
  onCancel?: () => void
}) {
  const row = state.mode === "edit" ? state.row : null
  const pick = state.mode === "create" && state.pick === true
  // Fixed lines keep their names; added and catalog lines rename.
  const namable = !row || isListTarget(row.input)
  // React Hook Form with the schema's resolver, shadcn's form pattern: it
  // validates on submit and then on every change, and moves focus to the
  // first field it refuses.
  const form = useForm<LineFormValues, unknown, LineValues>({
    resolver: zodResolver(lineFormSchema({ namable, kind: row?.input?.kind })),
    defaultValues: initialValues(state),
  })
  const bodyRef = useRef<HTMLDivElement>(null)
  const section = useWatch({ control: form.control, name: "section" })
  const basis = useWatch({ control: form.control, name: "basis" })
  const percent = isRateLine(basis, row?.input?.kind)
  const copy = amountCopy(basis, row, section)
  // Expenses read three ways; income reads monthly or yearly.
  const basisOptions =
    section === "expense" ? BASIS_OPTIONS : INCOME_BASIS_OPTIONS
  const sectionOptions = sections.map((value) => ({
    value,
    label: SECTION_NAME[value],
  }))
  const noun = SECTION_NOUN[section]

  // Edit swaps in for the view's body, so focus would drop to the page.
  useEffect(() => {
    bodyRef.current
      ?.querySelector<HTMLElement>(FIRST_FIELD)
      ?.focus({ preventScroll: true })
  }, [])

  return (
    <>
      <SheetHead
        title={row ? "Edit Line" : pick ? "New Line" : `Add ${noun} Line`}
        description={
          row
            ? `${row.label}, in the ${SECTION_NAME[section]} section.`
            : `Counts toward ${SECTION_TOTAL[section]}.`
        }
      />

      <form
        id={`${ID}-form`}
        noValidate
        onSubmit={form.handleSubmit(onSave)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div ref={bodyRef} className={SHEET_BODY}>
          <div className="p-4">
            <SheetSection title="Line" description="Feeds every year column.">
              <FieldGroup className="gap-5">
                {pick && (
                  <Controller
                    name="section"
                    control={form.control}
                    // The amount's rules follow the section.
                    rules={{ deps: ["amount"] }}
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor={`${ID}-section`}>
                          Section
                        </FieldLabel>
                        <Select
                          name={field.name}
                          value={field.value}
                          items={sectionOptions}
                          onValueChange={(next) => {
                            const option = sectionOptions.find(
                              (item) => item.value === next
                            )
                            if (!option || option.value === field.value) return
                            field.onChange(option.value)
                            // Each section reads its own bases.
                            form.setValue("basis", defaultBasis(option.value))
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
                              {sectionOptions.map((option) => (
                                <SelectItem
                                  key={option.value}
                                  value={option.value}
                                >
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

                <Controller
                  name="label"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={`${ID}-name`}>Name</FieldLabel>
                      <Input
                        {...field}
                        id={`${ID}-name`}
                        disabled={!namable}
                        placeholder={
                          section === "expense"
                            ? "Compliance"
                            : section === "cash"
                              ? "Earn-out"
                              : section === "returns"
                                ? "Tax savings"
                                : "Add-on seats"
                        }
                        autoComplete="off"
                        aria-invalid={fieldState.invalid}
                      />
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />

                {basis !== null && (
                  <Controller
                    name="basis"
                    control={form.control}
                    // The amount's rules follow the basis: a share is a rate.
                    rules={{ deps: ["amount"] }}
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor={`${ID}-basis`}>Basis</FieldLabel>
                        <Select
                          name={field.name}
                          value={field.value}
                          items={basisOptions}
                          onValueChange={(next) => {
                            const option = basisOptions.find(
                              (item) => item.value === next
                            )
                            if (option) field.onChange(option.value)
                          }}
                        >
                          <SelectTrigger
                            ref={field.ref}
                            id={`${ID}-basis`}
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
                              {basisOptions.map((option) => (
                                <SelectItem
                                  key={option.value}
                                  value={option.value}
                                >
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

                <Controller
                  name="amount"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={`${ID}-amount`}>
                        {copy.label}
                      </FieldLabel>
                      <InputGroup>
                        {!percent && <InputGroupAddon>$</InputGroupAddon>}
                        <InputGroupInput
                          {...field}
                          id={`${ID}-amount`}
                          inputMode="decimal"
                          autoComplete="off"
                          aria-invalid={fieldState.invalid}
                          className="tabular-nums"
                        />
                        {percent && (
                          <InputGroupAddon align="inline-end">
                            %
                          </InputGroupAddon>
                        )}
                      </InputGroup>
                      {/* The hint gives way to the message, so the field
                          keeps its height. */}
                      {fieldState.invalid ? (
                        <FieldError errors={[fieldState.error]} />
                      ) : (
                        <FieldDescription>{copy.hint}</FieldDescription>
                      )}
                    </Field>
                  )}
                />
              </FieldGroup>
            </SheetSection>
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
              Cancel
            </Button>
          ) : (
            <SheetClose
              render={
                <Button type="button" variant="outline" className="ms-auto" />
              }
            >
              Cancel
            </SheetClose>
          )}
          <Button type="submit">
            {row ? null : UI_ICONS.plus}
            {row ? "Save Line" : "Add Line"}
          </Button>
        </div>
      </form>
    </>
  )
}

export function LineSheet({
  state,
  total,
  sections,
  open,
  onOpenChange,
  onStateChange,
  onSave,
  onRemove,
  finalFocus,
}: {
  /** Kept while the sheet animates out, so its copy holds. */
  state: LineSheetState | null
  /** The viewed line's section row, for its share of the section's total. */
  total: GridRow | null
  /** The sections New Line may add to. */
  sections: SectionId[]
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The view asks for its form, and the form for its view back. */
  onStateChange: (state: LineSheetState) => void
  onSave: (values: LineValues) => void
  /** Removes the viewed line, once its confirm has been answered. */
  onRemove: (row: GridRow) => void
  finalFocus: () => HTMLElement | boolean
}) {
  const popupRef = useRef<HTMLDivElement>(null)
  const editRef = useRef<HTMLButtonElement>(null)
  const mode = state?.mode
  const previous = useRef({ mode, open })

  // Back from the form to the view, focus lands on Edit Line, not the page.
  useEffect(() => {
    const was = previous.current
    if (open && was.open && was.mode === "edit" && mode === "view") {
      editRef.current?.focus()
    }
    previous.current = { mode, open }
  }, [mode, open])

  let body: ReactNode = <SheetTitle className="sr-only">Line</SheetTitle>
  if (state?.mode === "view") {
    const { row } = state
    body = (
      <LineView
        key={`view-${row.id}`}
        row={row}
        total={total}
        editRef={editRef}
        onEdit={() => onStateChange({ mode: "edit", row, fromView: true })}
        onRemove={() => onRemove(row)}
      />
    )
  } else if (state) {
    const back =
      state.mode === "edit" && state.fromView
        ? () => onStateChange({ mode: "view", row: state.row })
        : undefined
    body = (
      <LineForm
        key={
          state.mode === "edit"
            ? `edit-${state.row.id}`
            : `create-${state.section}`
        }
        state={state}
        sections={sections}
        onSave={onSave}
        onCancel={back}
      />
    )
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        ref={popupRef}
        side="right"
        showCloseButton={false}
        // The view opens on Close, so Enter on open neither edits nor
        // removes; a form opens on its first field.
        initialFocus={() =>
          popupRef.current?.querySelector<HTMLElement>(
            mode === "view" ? CLOSE : FIRST_FIELD
          ) ?? true
        }
        finalFocus={finalFocus}
        className={SHEET_SHELL}
      >
        {body}
      </SheetContent>
    </Sheet>
  )
}
