import { useState, type Ref } from "react"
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
  type FieldError as FormFieldError,
  type UseFormReturn,
} from "react-hook-form"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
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

import { priceOf } from "./budget-math"
import { type LineDraft } from "./budget-store"
import { addDays } from "./burn-math"
import {
  IN_HOUSE_IDS,
  LINE_STATUS_IDS,
  LINE_STATUSES,
  PEOPLE,
  TODAY,
  UNITS,
  VENDOR_IDS,
  VENDORS,
  WORKSTREAM_IDS,
  WORKSTREAMS,
  type Line,
  type Unit,
} from "./data"
import { formatDay, formatMoney } from "./format"
import { AMOUNT_MAX, PARTS_MESSAGE, type LineValues } from "./form-schemas"
import { UI_ICONS } from "./icons"
import {
  CAP_BOX,
  NUMBER_TEXT,
  PersonFace,
  StatusBadge,
  VendorFace,
} from "./value-faces"

export type { LineValues } from "./form-schemas"

export const NEW_LINE: LineValues = {
  name: "",
  workstream: "build",
  vendorId: "kestrel",
  ownerId: null,
  status: "notStarted",
  // Four weeks from today until the dates are set.
  start: TODAY,
  end: addDays(TODAY, 27),
  hours: null,
  rate: null,
  qty: null,
  unit: "mo",
  price: null,
  fixed: null,
}

export const valuesOf = (line: Line): LineValues => ({
  name: line.name,
  workstream: line.workstream,
  vendorId: line.vendorId,
  ownerId: line.ownerId,
  status: line.status,
  start: line.start,
  end: line.end,
  hours: line.plan.hours || null,
  rate: line.plan.rate || null,
  qty: line.plan.qty || null,
  unit: line.plan.unit,
  price: line.plan.price || null,
  fixed: line.plan.fixed || null,
})

export const draftOf = (values: LineValues): LineDraft => ({
  ...values,
  hours: values.hours ?? 0,
  rate: values.hours ? (values.rate ?? 0) : 0,
  qty: values.qty ?? 0,
  price: values.qty ? (values.price ?? 0) : 0,
  fixed: values.fixed ?? 0,
})

const WORKSTREAM_ITEMS = WORKSTREAM_IDS.map((id) => ({
  value: id,
  label: WORKSTREAMS[id].label,
}))
const STATUS_ITEMS = LINE_STATUS_IDS.map((id) => ({
  value: id,
  label: LINE_STATUSES[id].label,
}))
const VENDOR_ITEMS = VENDOR_IDS.map((id) => ({
  value: id,
  label: VENDORS[id].name,
}))
const OWNER_ITEMS = IN_HOUSE_IDS.map((id) => ({
  value: id,
  label: PEOPLE[id].name,
}))
const UNIT_ITEMS = (Object.keys(UNITS) as Unit[]).map((id) => ({
  value: id,
  label: UNITS[id].label,
}))

const MONEY_FORMAT = {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
} as const

/** A part of the plan on a stepper. The steppers stop at its bounds; a
 *  figure typed past them stays as typed, for the schema to refuse in words.
 *  Zero or less reads as not typed. */
function AmountInput({
  id,
  value,
  max,
  step = 1,
  money = false,
  disabled = false,
  invalid = false,
  inputRef,
  onChange,
}: {
  id: string
  value: number | null
  max: number
  step?: number
  money?: boolean
  disabled?: boolean
  invalid?: boolean
  /** The form's handle, so a refusal focuses the input. */
  inputRef: Ref<HTMLInputElement>
  onChange: (value: number | null) => void
}) {
  return (
    <NumberField
      id={id}
      value={value}
      min={0}
      max={max}
      allowOutOfRange
      step={step}
      disabled={disabled}
      format={money ? MONEY_FORMAT : undefined}
      onValueChange={(next: number | null) =>
        onChange(next === null || next <= 0 ? null : Math.round(next))
      }
    >
      <NumberFieldGroup aria-invalid={invalid || undefined}>
        <NumberFieldDecrement />
        <NumberFieldInput ref={inputRef} className={NUMBER_TEXT} />
        <NumberFieldIncrement />
      </NumberFieldGroup>
    </NumberField>
  )
}

// A calendar day is local; the data keeps the ISO day it stands for.
const localDayOf = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number)
  return new Date(year, month - 1, day)
}

const isoDayOf = (date: Date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-")

/** A plan day picked on a calendar; days before `min` are off. */
function DayField({
  id,
  label,
  value,
  min,
  locked = false,
  hint,
  invalid = false,
  error,
  buttonRef,
  onChange,
}: {
  id: string
  label: string
  value: string
  min?: string
  locked?: boolean
  hint?: string
  invalid?: boolean
  error?: FormFieldError
  /** The form's handle, so a refusal focuses the picker. */
  buttonRef: Ref<HTMLButtonElement>
  onChange: (day: string) => void
}) {
  const [open, setOpen] = useState(false)
  const selected = localDayOf(value)

  return (
    <Field data-invalid={invalid}>
      <FieldLabel id={`${id}-label`} htmlFor={id}>
        {label}
      </FieldLabel>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              ref={buttonRef}
              id={id}
              type="button"
              variant="outline"
              disabled={locked}
              // Named by the label and its own text, so the day is read too.
              aria-labelledby={`${id}-label ${id}`}
              aria-invalid={invalid}
              className="w-full justify-between font-normal tabular-nums"
            />
          }
        >
          <span className="truncate">{formatDay(value)}</span>
          <span className="flex text-muted-foreground" data-icon="inline-end">
            {UI_ICONS.calendar}
          </span>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={selected}
            defaultMonth={selected}
            disabled={min ? { before: localDayOf(min) } : undefined}
            onSelect={(date: Date | undefined) => {
              if (!date) return
              onChange(isoDayOf(date))
              setOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
      {invalid ? (
        <FieldError errors={[error]} />
      ) : hint ? (
        <FieldDescription>{hint}</FieldDescription>
      ) : null}
    </Field>
  )
}

/**
 * A line's fields, each a Controller on the form's schema (shadcn's form
 * pattern). After a refused save every change checks again, and `deps`
 * re-checks the rules a field feeds: hours the rate, licenses the price, any
 * part the "add a part" rule on Hours, the start the end, the vendor its
 * owner.
 */
export function LineFormFields({
  idPrefix,
  form,
  line,
}: {
  idPrefix: string
  form: UseFormReturn<LineValues>
  /** The saved line on an edit; null on Add Line. */
  line: Line | null
}) {
  const id = (key: string) => `${idPrefix}-${key}`
  const { control } = form
  const values = form.watch()
  const draft = draftOf(values)
  const budget = priceOf(draft, draft)
  // Spend to date was billed at the saved rate and price, so they hold.
  const rateLocked = (line?.actual.hours ?? 0) > 0
  const priceLocked = (line?.actual.qty ?? 0) > 0
  const spent = line
    ? line.actual.hours + line.actual.qty + line.actual.fixed > 0
    : false
  const saved = line ? priceOf(line.plan, line.plan) : null
  // "Add a part" is Hours' refusal, but it is shown under the budget and
  // marks all three parts; a figure over the cap stays Hours' own.
  const hoursError = form.formState.errors.hours
  const partsError =
    hoursError?.message === PARTS_MESSAGE ? hoursError : undefined

  return (
    <FieldGroup>
      {/* Name and vendor share a row; an in-house owner drops in under the
          vendor it belongs to. */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          name="name"
          control={control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={id("name")}>Name</FieldLabel>
              <Input
                {...field}
                id={id("name")}
                placeholder="What the money buys"
                aria-invalid={fieldState.invalid}
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <Controller
          name="vendorId"
          control={control}
          rules={{ deps: ["ownerId"] }}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={id("vendor")}>Vendor</FieldLabel>
              <Select
                name={field.name}
                value={field.value}
                items={VENDOR_ITEMS}
                onValueChange={(value) => {
                  const vendorId = VENDOR_IDS.find((item) => item === value)
                  if (!vendorId) return
                  if (vendorId !== "inhouse") form.setValue("ownerId", null)
                  field.onChange(vendorId)
                }}
              >
                <SelectTrigger
                  ref={field.ref}
                  id={id("vendor")}
                  aria-invalid={fieldState.invalid}
                  className="w-full"
                >
                  <SelectValue>
                    <VendorFace vendorId={field.value} />
                  </SelectValue>
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectGroup>
                    {VENDOR_IDS.map((vendorId) => (
                      <SelectItem key={vendorId} value={vendorId}>
                        <VendorFace vendorId={vendorId} plain />
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        {/* Mounted with the vendor, even while it is not in-house, so the
            form checks and focuses Owner in its place in the form. */}
        <Controller
          name="ownerId"
          control={control}
          render={({ field, fieldState }) =>
            values.vendorId === "inhouse" ? (
              <Field
                data-invalid={fieldState.invalid}
                className="sm:col-start-2"
              >
                <FieldLabel htmlFor={id("owner")}>Owner</FieldLabel>
                <Select
                  name={field.name}
                  value={field.value}
                  items={OWNER_ITEMS}
                  onValueChange={(value) => {
                    const ownerId = IN_HOUSE_IDS.find((item) => item === value)
                    if (ownerId) field.onChange(ownerId)
                  }}
                >
                  <SelectTrigger
                    ref={field.ref}
                    id={id("owner")}
                    className="w-full"
                    aria-invalid={fieldState.invalid}
                  >
                    <SelectValue placeholder="Pick a person" />
                  </SelectTrigger>
                  <SelectContent align="start" alignItemWithTrigger={false}>
                    <SelectGroup>
                      {IN_HOUSE_IDS.map((personId) => (
                        <SelectItem key={personId} value={personId}>
                          <PersonFace person={PEOPLE[personId]} plain />
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            ) : (
              <></>
            )
          }
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          name="workstream"
          control={control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={id("workstream")}>Workstream</FieldLabel>
              <Select
                name={field.name}
                value={field.value}
                items={WORKSTREAM_ITEMS}
                onValueChange={(value) => {
                  const workstream = WORKSTREAM_IDS.find(
                    (item) => item === value
                  )
                  if (workstream) field.onChange(workstream)
                }}
              >
                <SelectTrigger
                  ref={field.ref}
                  id={id("workstream")}
                  aria-invalid={fieldState.invalid}
                  className="w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectGroup>
                    {WORKSTREAM_ITEMS.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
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
          name="status"
          control={control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={id("status")}>Status</FieldLabel>
              <Select
                name={field.name}
                value={field.value}
                items={STATUS_ITEMS}
                onValueChange={(value) => {
                  const status = LINE_STATUS_IDS.find((item) => item === value)
                  if (status) field.onChange(status)
                }}
              >
                <SelectTrigger
                  ref={field.ref}
                  id={id("status")}
                  aria-invalid={fieldState.invalid}
                  className="w-full"
                >
                  <SelectValue>
                    <StatusBadge status={field.value} />
                  </SelectValue>
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectGroup>
                    {LINE_STATUS_IDS.map((status) => (
                      <SelectItem
                        key={status}
                        value={status}
                        // Spend to date means it started; a new line has none
                        // to close on.
                        disabled={
                          (status === "notStarted" && spent) ||
                          (status === "done" && !line)
                        }
                      >
                        <StatusBadge status={status} />
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {fieldState.invalid ? (
                <FieldError errors={[fieldState.error]} />
              ) : (
                <FieldDescription>
                  {field.value === "done"
                    ? "Done locks the forecast to the actual"
                    : spent
                      ? "Spend to date means it has started"
                      : "A line not started forecasts its plan"}
                </FieldDescription>
              )}
            </Field>
          )}
        />
      </div>

      {/* The plan's span: the grid's schedule and the forecast finish
          read from these. */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          name="start"
          control={control}
          rules={{ deps: ["end"] }}
          render={({ field, fieldState }) => (
            <DayField
              id={id("start")}
              label="Starts"
              value={field.value}
              locked={spent}
              hint={spent ? "Spend to date fixes the start" : undefined}
              invalid={fieldState.invalid}
              error={fieldState.error}
              buttonRef={field.ref}
              onChange={(start) => {
                if (values.end < start) form.setValue("end", start)
                field.onChange(start)
              }}
            />
          )}
        />
        <Controller
          name="end"
          control={control}
          render={({ field, fieldState }) => (
            <DayField
              id={id("end")}
              label="Ends"
              value={field.value}
              min={values.start}
              invalid={fieldState.invalid}
              error={fieldState.error}
              buttonRef={field.ref}
              onChange={field.onChange}
            />
          )}
        />
      </div>

      {/* The three parts, named as the grid's column groups. */}
      <FieldSet>
        <FieldLegend className="sr-only">Labor</FieldLegend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            name="hours"
            control={control}
            rules={{ deps: ["rate"] }}
            render={({ field, fieldState }) => {
              const own = fieldState.invalid && !partsError
              return (
                <Field data-invalid={own}>
                  <FieldLabel htmlFor={id("hours")}>Hours</FieldLabel>
                  <AmountInput
                    id={id("hours")}
                    value={field.value}
                    max={AMOUNT_MAX.hours}
                    invalid={fieldState.invalid}
                    inputRef={field.ref}
                    onChange={field.onChange}
                  />
                  {own && <FieldError errors={[fieldState.error]} />}
                </Field>
              )
            }}
          />
          <Controller
            name="rate"
            control={control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={id("rate")}>Rate</FieldLabel>
                <AmountInput
                  id={id("rate")}
                  value={field.value}
                  max={AMOUNT_MAX.rate}
                  money
                  disabled={rateLocked || !values.hours}
                  invalid={fieldState.invalid}
                  inputRef={field.ref}
                  onChange={field.onChange}
                />
                {fieldState.invalid ? (
                  <FieldError errors={[fieldState.error]} />
                ) : rateLocked ? (
                  <FieldDescription>
                    Locked, hours are billed at it
                  </FieldDescription>
                ) : null}
              </Field>
            )}
          />
        </div>
      </FieldSet>

      {/* Licenses and the fixed fee share a row of four equal columns; the
          labels name each part, so the group titles are for readers only. */}
      <div className="grid gap-4 sm:grid-cols-4">
        <FieldSet className="sm:col-span-3">
          <FieldLegend className="sr-only">Licenses</FieldLegend>
          <div className="grid gap-4 sm:grid-cols-3">
            <Controller
              name="qty"
              control={control}
              rules={{ deps: ["hours", "price"] }}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={id("qty")}>Licenses</FieldLabel>
                  <AmountInput
                    id={id("qty")}
                    value={field.value}
                    max={AMOUNT_MAX.qty}
                    invalid={fieldState.invalid || Boolean(partsError)}
                    inputRef={field.ref}
                    onChange={field.onChange}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <Controller
              name="unit"
              control={control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={id("unit")}>Unit</FieldLabel>
                  <Select
                    name={field.name}
                    value={field.value}
                    items={UNIT_ITEMS}
                    disabled={priceLocked}
                    onValueChange={(value) => {
                      const unit = UNIT_ITEMS.find(
                        (item) => item.value === value
                      )
                      if (unit) field.onChange(unit.value)
                    }}
                  >
                    <SelectTrigger
                      ref={field.ref}
                      id={id("unit")}
                      aria-invalid={fieldState.invalid}
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="start" alignItemWithTrigger={false}>
                      <SelectGroup>
                        {UNIT_ITEMS.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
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
            <Controller
              name="price"
              control={control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={id("price")}>Price</FieldLabel>
                  <AmountInput
                    id={id("price")}
                    value={field.value}
                    max={AMOUNT_MAX.price}
                    money
                    disabled={priceLocked || !values.qty}
                    invalid={fieldState.invalid}
                    inputRef={field.ref}
                    onChange={field.onChange}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </div>
          {priceLocked ? (
            <FieldDescription>
              Unit and price are locked, invoices are in
            </FieldDescription>
          ) : null}
        </FieldSet>

        <FieldSet>
          <FieldLegend className="sr-only">Fixed</FieldLegend>
          <Controller
            name="fixed"
            control={control}
            rules={{ deps: ["hours"] }}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={id("fixed")}>Fixed Fee</FieldLabel>
                <AmountInput
                  id={id("fixed")}
                  value={field.value}
                  max={AMOUNT_MAX.fixed}
                  step={100}
                  money
                  invalid={fieldState.invalid || Boolean(partsError)}
                  inputRef={field.ref}
                  onChange={field.onChange}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
        </FieldSet>
      </div>

      <Field data-invalid={Boolean(partsError)}>
        <div
          aria-live="polite"
          className="flex items-center justify-between gap-3 text-sm"
        >
          <span className={cn("text-muted-foreground", CAP_BOX)}>Budget</span>
          <span
            className={cn("flex items-center gap-1.5 tabular-nums", CAP_BOX)}
          >
            {saved !== null && saved !== budget ? (
              <>
                <span className="text-muted-foreground line-through">
                  {formatMoney(saved)}
                </span>
                <span className="sr-only">to</span>
              </>
            ) : null}
            {formatMoney(budget)}
          </span>
        </div>
        {partsError ? <FieldError errors={[partsError]} /> : null}
      </Field>
    </FieldGroup>
  )
}
