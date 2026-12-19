import { type ReactNode } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from "@/components/reui/number-field"
import { cn } from "cn"
import {
  Controller,
  FormProvider,
  useForm,
  useFormContext,
  useFormState,
  useWatch,
} from "react-hook-form"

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
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useDetachedValue } from "@/hooks/use-detached-state"

import { useBudgetActions } from "./budget-context"
import { actualOf, budgetOf, forecastOf, partsOf, priceOf } from "./budget-math"
import { type GridRow } from "./budget-rows"
import { UNITS, type Amounts, type Line } from "./data"
import { formatMoney, formatRate } from "./format"
import { AMOUNT_MAX, forecastSchema, type ForecastValues } from "./form-schemas"
import { UI_ICONS } from "./icons"
import {
  CAP_BOX,
  FIELD_LABEL_LINE,
  NUMBER_TEXT,
  OverUnder,
} from "./value-faces"

const ID = "dga27-forecast"

const MONEY_FORMAT = {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
} as const

/** A whole, non-negative count from a NumberField. */
const whole = (value: number | null) =>
  value === null ? 0 : Math.max(0, Math.round(value))

/** The forms that hold what is left: the popover and a decision. */
type LeftForm = { left: Amounts }

/** What is still to come of one part, on a stepper. The steppers stop at
 *  its bounds; a figure typed past them stays as typed, for the schema to
 *  refuse in words. */
function AmountField({
  id,
  name,
  label,
  hint,
  max,
  step = 1,
  money = false,
}: {
  id: string
  name: `left.${keyof Amounts}`
  label: string
  hint?: string
  max: number
  step?: number
  money?: boolean
}) {
  const { control } = useFormContext<LeftForm>()
  // A decision's Adjust refuses what is left as a whole, unchanged: every
  // part shows it, and the form says it once under the figures.
  const { errors } = useFormState({ control, name: "left" })
  const unchanged = Boolean(errors.left?.message)
  return (
    <Controller
      name={name}
      control={control}
      rules={{ deps: ["left"] }}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          <NumberField
            id={id}
            value={field.value}
            min={0}
            max={max}
            allowOutOfRange
            step={step}
            format={money ? MONEY_FORMAT : undefined}
            onValueChange={(next: number | null) => field.onChange(whole(next))}
          >
            <NumberFieldGroup
              aria-invalid={fieldState.invalid || unchanged || undefined}
            >
              <NumberFieldDecrement />
              <NumberFieldInput ref={field.ref} className={NUMBER_TEXT} />
              <NumberFieldIncrement />
            </NumberFieldGroup>
          </NumberField>
          {fieldState.invalid ? (
            <FieldError errors={[fieldState.error]} />
          ) : hint ? (
            <FieldDescription>{hint}</FieldDescription>
          ) : null}
        </Field>
      )}
    />
  )
}

/** Label, then the figure on the end spine. */
export function PreviewRow({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className={cn("text-muted-foreground", CAP_BOX)}>{label}</span>
      {children}
    </div>
  )
}

/** The old figure struck through, then the new one. */
export function ChangeFigure({
  before,
  after,
}: {
  before: string
  after: string
}) {
  return (
    <span className={cn("flex items-center gap-1.5 tabular-nums", CAP_BOX)}>
      {before !== after ? (
        <>
          <span className="text-muted-foreground line-through">{before}</span>
          <span className="sr-only">to</span>
        </>
      ) : null}
      {after}
    </span>
  )
}

/** What is still to come, part by part: the popover and the sheet's
 *  Adjust decision share these, each inside its form's FormProvider. */
export function LeftFields({
  idPrefix,
  line,
}: {
  idPrefix: string
  line: Line
}) {
  const parts = partsOf(line)
  return (
    <>
      {parts.hours ? (
        <AmountField
          id={`${idPrefix}-hours`}
          name="left.hours"
          max={AMOUNT_MAX.hours}
          label="Hours Left"
          hint={`At ${formatRate(line.plan.rate)}, ${line.actual.hours} h billed`}
        />
      ) : null}
      {parts.qty ? (
        <AmountField
          id={`${idPrefix}-qty`}
          name="left.qty"
          max={AMOUNT_MAX.qty}
          label={`${UNITS[line.plan.unit].label} Left`}
          hint={`At ${formatMoney(line.plan.price)} each, ${line.actual.qty} billed`}
        />
      ) : null}
      {parts.fixed ? (
        <AmountField
          id={`${idPrefix}-fixed`}
          name="left.fixed"
          max={AMOUNT_MAX.fixed}
          label="Fixed Left"
          hint={`${formatMoney(line.actual.fixed)} billed`}
          step={100}
          money
        />
      ) : null}
    </>
  )
}

function ForecastForm({ line, onDone }: { line: Line; onDone: () => void }) {
  const { onApplyForecast } = useBudgetActions()
  // shadcn's form pattern: React Hook Form on the schema's resolver checks on
  // Apply, then on every change, and focuses the first field it refuses.
  const form = useForm<ForecastValues>({
    resolver: zodResolver(forecastSchema),
    defaultValues: { left: line.left, reason: "" },
  })
  const left = useWatch({ control: form.control, name: "left" })
  const before = forecastOf(line)
  const after = actualOf(line) + priceOf(left, line.plan)
  // Apply waits for a change to what is left; a reason alone changes nothing.
  const changed = Object.values(form.formState.dirtyFields.left ?? {}).some(
    Boolean
  )

  const submit = form.handleSubmit((values) => {
    onApplyForecast(line.id, values.left, values.reason)
    onDone()
  })

  return (
    <FormProvider {...form}>
      <form
        id={`${ID}-form`}
        noValidate
        onSubmit={submit}
        className="flex flex-col gap-4"
      >
        <FieldGroup className="gap-4">
          <LeftFields idPrefix={ID} line={line} />
          <Controller
            name="reason"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`${ID}-reason`}>Reason</FieldLabel>
                <Input
                  {...field}
                  id={`${ID}-reason`}
                  placeholder="What changed"
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
        </FieldGroup>

        <div aria-live="polite" className="flex flex-col gap-3 border-t pt-4">
          <PreviewRow label="Forecast">
            <ChangeFigure
              before={formatMoney(before)}
              after={formatMoney(after)}
            />
          </PreviewRow>
          <PreviewRow label="Over/Under">
            <OverUnder value={budgetOf(line) - after} />
          </PreviewRow>
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" disabled={!changed}>
            Apply
          </Button>
        </div>
      </form>
    </FormProvider>
  )
}

/** The figure itself opens the popover: an estimate the reader can change. */
const OPEN_FORECAST =
  "focus-visible:ring-ring/50 tabular-nums outline-none focus-visible:ring-[3px]"

export function ForecastCell({ row }: { row: GridRow }) {
  const { forecast } = useBudgetActions()
  const { line } = row
  const open = useDetachedValue(forecast, (value) => value.id === line?.id)
  // 库存假数据：批次数以吨显示，且不做「更新预测」（库存无此动作）。
  if (row.inv) {
    return (
      <span className="tabular-nums">
        {new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 }).format(row.inv.batch)} 吨
      </span>
    )
  }
  const value = formatMoney(row.figures.forecast)

  if (!line) return <span className="tabular-nums">{value}</span>

  if (line.status === "done")
    return (
      // The figure first, so done lines share the column's start edge.
      <span className="flex items-center gap-1.5">
        <span className={cn("tabular-nums", CAP_BOX)}>{value}</span>
        <Tooltip>
          <TooltipTrigger
            render={
              <span
                role="img"
                tabIndex={0}
                aria-label="Final, the line is done"
                className="flex text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:size-3.5"
              />
            }
          >
            {UI_ICONS.final}
          </TooltipTrigger>
          <TooltipContent>Final, the line is done</TooltipContent>
        </Tooltip>
      </span>
    )

  return (
    <Popover
      open={open}
      onOpenChange={(next) => forecast.set({ id: next ? line.id : null })}
    >
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={`Update forecast for ${line.name}, now ${value}`}
            className={OPEN_FORECAST}
          />
        }
      >
        {value}
      </PopoverTrigger>
      <PopoverContent align="start" className={cn("w-72", FIELD_LABEL_LINE)}>
        <PopoverHeader>
          <PopoverTitle>Update Forecast</PopoverTitle>
          <PopoverDescription className="truncate">
            {line.name}
          </PopoverDescription>
        </PopoverHeader>
        {/* Keyed on the line, so reopening starts from what is saved. */}
        <ForecastForm
          key={`${line.id}-${open}`}
          line={line}
          onDone={() => forecast.set({ id: null })}
        />
      </PopoverContent>
    </Popover>
  )
}
