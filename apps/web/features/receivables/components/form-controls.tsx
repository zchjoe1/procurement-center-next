import { useState } from "react"
import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from "@/components/reui/number-field"
import { type ControllerFieldState, type RefCallBack } from "react-hook-form"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

import { type CurrencyCode } from "./data"
import { formatDayYear } from "./format"
import { UI_ICONS } from "./icons"

/** A number field's figure at the Input's size: 14px on a phone, 12px from
 *  md, as Budgets' (2026-11-17, standard type in every sheet). The CLI's
 *  NumberField sets 14px at every width, beside 12px inputs and selects. */
const NUMBER_TEXT = "tabular-nums md:text-xs/relaxed"

/** What a Controller's field spreads onto these controls, as onto an Input:
 *  the value, its setter, and the ref a refused submit focuses. */
interface FieldProps<T> {
  value: T
  onChange: (value: T) => void
  onBlur?: () => void
  ref?: RefCallBack
  /** Where the field's error and invalid state come from. */
  fieldState: ControllerFieldState
}

/** Whole units in the currency's own symbol. */
const moneyFormat = (currency: CurrencyCode) =>
  ({ style: "currency", currency, maximumFractionDigits: 0 }) as const

export function MoneyField({
  id,
  label,
  currency,
  max,
  hint,
  value,
  onChange,
  onBlur,
  ref,
  fieldState,
}: FieldProps<number | null> & {
  id: string
  label: string
  currency: CurrencyCode
  /** Where the steppers stop. A typed amount past it is left as typed, for
   *  the form's schema to refuse in words. */
  max?: number
  hint?: string
}) {
  return (
    <Field data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NumberField
        id={id}
        value={value}
        min={0}
        max={max}
        allowOutOfRange
        step={50}
        format={moneyFormat(currency)}
        onValueChange={(next: number | null) =>
          onChange(next === null || next <= 0 ? null : Math.round(next))
        }
      >
        <NumberFieldGroup aria-invalid={fieldState.invalid}>
          <NumberFieldDecrement />
          <NumberFieldInput
            ref={ref}
            aria-invalid={fieldState.invalid}
            onBlur={onBlur}
            className={NUMBER_TEXT}
          />
          <NumberFieldIncrement />
        </NumberFieldGroup>
      </NumberField>
      {fieldState.invalid ? (
        <FieldError errors={[fieldState.error]} />
      ) : hint ? (
        <FieldDescription>{hint}</FieldDescription>
      ) : null}
    </Field>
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

/** A day picked on a calendar; days outside min and max are off. */
export function DayField({
  id,
  label,
  min,
  max,
  hint,
  value,
  onChange,
  onBlur,
  ref,
  fieldState,
}: FieldProps<string> & {
  id: string
  label: string
  min?: string
  max?: string
  hint?: string
}) {
  const [open, setOpen] = useState(false)
  const selected = localDayOf(value)
  const disabled = [
    ...(min ? [{ before: localDayOf(min) }] : []),
    ...(max ? [{ after: localDayOf(max) }] : []),
  ]

  return (
    <Field data-invalid={fieldState.invalid}>
      <FieldLabel id={`${id}-label`} htmlFor={id}>
        {label}
      </FieldLabel>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          ref={ref}
          onBlur={onBlur}
          render={
            <Button
              id={id}
              type="button"
              variant="outline"
              // Named by the label and its own text, so the day is read too.
              aria-labelledby={`${id}-label ${id}`}
              aria-invalid={fieldState.invalid}
              className="w-full justify-between font-normal tabular-nums"
            />
          }
        >
          <span className="truncate">{formatDayYear(value)}</span>
          <span className="flex text-muted-foreground" data-icon="inline-end">
            {UI_ICONS.calendar}
          </span>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={selected}
            defaultMonth={selected}
            disabled={disabled}
            onSelect={(date: Date | undefined) => {
              if (!date) return
              onChange(isoDayOf(date))
              setOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
      {fieldState.invalid ? (
        <FieldError errors={[fieldState.error]} />
      ) : hint ? (
        <FieldDescription>{hint}</FieldDescription>
      ) : null}
    </Field>
  )
}
