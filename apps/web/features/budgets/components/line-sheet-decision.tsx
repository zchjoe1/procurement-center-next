import type { ReactNode } from "react"

import { zodResolver } from "@hookform/resolvers/zod"
import { Alert, AlertDescription } from "@/components/reui/alert"
import { Controller, FormProvider, useForm, useWatch } from "react-hook-form"

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import {
  actualOf,
  budgetOf,
  forecastAmountsOf,
  forecastOf,
  partsOf,
  priceOf,
  shortfallOf,
} from "./budget-math"
import { UNITS, type Change, type Line } from "./data"
import { ChangeFigure, LeftFields, PreviewRow } from "./forecast-popover"
import { decisionSchemaFor, type DecisionValues } from "./form-schemas"
import { formatCount, formatMoney } from "./format"
import { UI_ICONS } from "./icons"
import {
  DECISION_FORM_ID,
  DECISION_PREFIX,
  type Decision,
  type DecisionDraft,
} from "./line-sheet-shared"
import {
  decisionsOf,
  heldLeftOf,
  LatestChange,
  recipientOf,
} from "./line-sheet-decision-parts"
import { ChangeRow } from "./line-sheet-parts"
import { CAP_BOX, OverUnder } from "./value-faces"
import { WeeklySpend } from "./weekly-spend"

export function DecisionTab({
  line,
  workstream,
  changes,
  reserve,
  initial,
  onDecide,
}: {
  line: Line
  /** The lines in the line's workstream, for its weekly spend. */
  workstream: Line[]
  changes: Change[]
  reserve: number
  initial: Decision | null
  onDecide: (draft: DecisionDraft) => void
}) {
  const allowed = decisionsOf(line)
  const shortfall = shortfallOf(line)
  const covering = shortfall > 0
  const amount = Math.abs(shortfall)
  // shadcn's form pattern: React Hook Form on the schema's resolver checks on
  // save, then on every change. The schema reads the line, what Cover needs
  // from the contingency and what Adjust has to change; React Hook Form takes
  // its options afresh on each render, so it always reads this one.
  const form = useForm<DecisionValues>({
    resolver: zodResolver(
      decisionSchemaFor({ shortfall, reserve, current: line.left })
    ),
    defaultValues: { decision: initial, left: line.left, note: "" },
  })
  const [decision, left] = useWatch({
    control: form.control,
    name: ["decision", "left"],
  })
  const short = decision === "move" && covering && amount > reserve
  const budget = budgetOf(line)
  const held = heldLeftOf(line)
  const forecast = forecastOf(line)
  const afterAdjust = actualOf(line) + priceOf(left, line.plan)
  const recipient = recipientOf(line)
  const shortId = `${DECISION_PREFIX}-short`

  const submit = form.handleSubmit(
    (values) => {
      if (!values.decision) return
      onDecide({
        decision: values.decision,
        left:
          values.decision === "adjust"
            ? values.left
            : values.decision === "hold"
              ? held
              : line.left,
        note: values.note,
      })
    },
    (errors) => {
      // "Change what is left first" is no one part's: the first part shown
      // takes the focus.
      if (!errors.left?.message) return
      const parts = partsOf(line)
      const first = (["hours", "qty", "fixed"] as const).find(
        (part) => parts[part]
      )
      if (first) form.setFocus(`left.${first}`)
    }
  )

  const effect: Record<Decision, string> = {
    move: covering
      ? `Moves ${formatMoney(amount)} from contingency into the plan.`
      : `Returns ${formatMoney(amount)} to contingency.`,
    adjust: "Changes what is left. The plan stays.",
    hold: "Holds the vendor to the plan: what is left shrinks to fit.",
  }

  const forecastParts = forecastAmountsOf(line)
  const moveRows: ReactNode[] = []
  if (forecastParts.hours !== line.plan.hours)
    moveRows.push(
      <ChangeRow
        key="hours"
        label="Hours"
        before={formatCount(line.plan.hours)}
        after={formatCount(forecastParts.hours)}
      />
    )
  if (forecastParts.qty !== line.plan.qty)
    moveRows.push(
      <ChangeRow
        key="qty"
        label={UNITS[line.plan.unit].label}
        before={formatCount(line.plan.qty)}
        after={formatCount(forecastParts.qty)}
      />
    )
  if (forecastParts.fixed !== line.plan.fixed)
    moveRows.push(
      <ChangeRow
        key="fixed"
        label="Fixed"
        before={formatMoney(line.plan.fixed)}
        after={formatMoney(forecastParts.fixed)}
      />
    )

  const options = [
    {
      value: "move" as const,
      label: covering || shortfall === 0 ? "Cover" : "Release",
      icon: UI_ICONS.reserve,
    },
    { value: "adjust" as const, label: "Adjust", icon: UI_ICONS.forecast },
    { value: "hold" as const, label: "Hold", icon: UI_ICONS.hold },
  ]

  return (
    <form
      id={DECISION_FORM_ID}
      noValidate
      onSubmit={submit}
      className="flex flex-col gap-4"
    >
      <LatestChange changes={changes} />
      <WeeklySpend line={line} lines={workstream} />

      {decision === null ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>No Decision Needed</EmptyTitle>
            <EmptyDescription>The line is done and on budget.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <FieldGroup className="gap-4">
          <Controller
            name="decision"
            control={form.control}
            rules={{ deps: ["left", "note"] }}
            render={({ field, fieldState }) => (
              <FieldSet className="gap-2" data-invalid={fieldState.invalid}>
                <FieldLegend variant="label">Decision</FieldLegend>
                <ToggleGroup
                  multiple={false}
                  value={field.value ? [field.value] : []}
                  onValueChange={(value: string[]) => {
                    const next = options.find((item) => item.value === value[0])
                    if (next) field.onChange(next.value)
                  }}
                  variant="outline"
                  spacing={0}
                  aria-label="Decision"
                  // Refused only when the contingency is short; the alert
                  // under the figures says so.
                  aria-invalid={fieldState.invalid}
                  aria-describedby={fieldState.invalid ? shortId : undefined}
                  className="w-full bg-muted"
                >
                  {options.map((item) => (
                    <ToggleGroupItem
                      key={item.value}
                      // The pressed choice takes the focus on a refusal.
                      ref={item.value === field.value ? field.ref : undefined}
                      value={item.value}
                      disabled={!allowed[item.value]}
                      className="flex-1 text-foreground/80 data-pressed:bg-background data-pressed:text-foreground dark:data-pressed:bg-input/50"
                    >
                      {item.icon}
                      <span className={CAP_BOX}>{item.label}</span>
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <FieldDescription>{effect[decision]}</FieldDescription>
              </FieldSet>
            )}
          />

          {decision === "move" ? (
            <div className="flex flex-col gap-3">
              {moveRows}
              <ChangeRow
                label="Line budget"
                before={formatMoney(budget)}
                after={formatMoney(budget + shortfall)}
              />
              <ChangeRow
                label="Contingency"
                before={formatMoney(reserve)}
                after={formatMoney(reserve - shortfall)}
              />
              {short ? (
                <Alert id={shortId} variant="destructive">
                  {UI_ICONS.warning}
                  <AlertDescription>
                    Contingency has {formatMoney(reserve)} left, short of{" "}
                    {formatMoney(amount)}.
                  </AlertDescription>
                </Alert>
              ) : null}
            </div>
          ) : decision === "adjust" ? (
            <div className="flex flex-col gap-4">
              {/* Each count as wide as its hint; the stepper only fits a figure. */}
              <div className="flex flex-wrap gap-x-6 gap-y-4 *:w-auto [&_[data-slot=number-field]]:w-32">
                <FormProvider {...form}>
                  <LeftFields idPrefix={DECISION_PREFIX} line={line} />
                </FormProvider>
              </div>
              <div className="flex flex-col gap-3">
                <PreviewRow label="Forecast">
                  <ChangeFigure
                    before={formatMoney(forecast)}
                    after={formatMoney(afterAdjust)}
                  />
                </PreviewRow>
                <PreviewRow label="Over/Under">
                  <OverUnder value={budget - afterAdjust} />
                </PreviewRow>
              </div>
              {form.formState.errors.left?.message ? (
                <FieldError errors={[form.formState.errors.left]} />
              ) : null}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {line.left.hours !== held.hours ? (
                <ChangeRow
                  label="Hours Left"
                  before={formatCount(line.left.hours)}
                  after={formatCount(held.hours)}
                />
              ) : null}
              {line.left.qty !== held.qty ? (
                <ChangeRow
                  label={`${UNITS[line.plan.unit].label} Left`}
                  before={formatCount(line.left.qty)}
                  after={formatCount(held.qty)}
                />
              ) : null}
              {line.left.fixed !== held.fixed ? (
                <ChangeRow
                  label="Fixed Left"
                  before={formatMoney(line.left.fixed)}
                  after={formatMoney(held.fixed)}
                />
              ) : null}
              <ChangeRow
                label="Forecast"
                before={formatMoney(forecast)}
                after={formatMoney(actualOf(line) + priceOf(held, line.plan))}
              />
            </div>
          )}

          <Controller
            name="note"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`${DECISION_PREFIX}-note`}>
                  Note to {recipient}
                </FieldLabel>
                <Textarea
                  {...field}
                  id={`${DECISION_PREFIX}-note`}
                  rows={3}
                  placeholder={
                    decision === "hold"
                      ? "What has to fit inside the plan"
                      : decision === "adjust"
                        ? "What changed, if anything"
                        : "Why the budget moves"
                  }
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
        </FieldGroup>
      )}
    </form>
  )
}
