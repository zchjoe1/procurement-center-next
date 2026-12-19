/**
 * The store form body, shared by New Store and Edit Store: three sections, a
 * format picker of option cards, place pickers that narrow market by market
 * and a live preview of the grid row. Pickers draw the grid's value faces.
 */
import { useState, type ReactNode } from "react"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  RadioGroup,
  RadioGroupItem,
} from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import {
  COUNTRY_ORDER,
  COUNTRY_REGION,
  foldText,
  FORMAT_DETAIL,
  FORMAT_ORDER,
  GEO,
  MANAGERS,
  NEW_STORE_OPENING,
  REGION_LABEL,
  REPORT_DATE,
  statesOf,
  STATUS_ORDER,
  subregionsOf,
  type CountryCode,
  type StoreDraft,
  type StoreFormat,
  type StoreStatus,
} from "./data"
import { UI_ICONS } from "./icons"
import {
  formatCompactCurrency,
  formatDate,
  formatWholeCurrency,
  type FormatBand,
} from "./store-metrics"
import {
  CountryFace,
  ManagerFace,
  StatusFace,
  StoreRowFace,
} from "./value-faces"

export type DraftErrors = Partial<
  Record<
    "name" | "subregion" | "state" | "area" | "plan" | "openingDate",
    string
  >
>

/** The control each error belongs to, by its id suffix. */
export const ERROR_FIELD: Record<keyof DraftErrors, string> = {
  name: "name",
  subregion: "subregion",
  state: "state",
  area: "area",
  plan: "plan",
  openingDate: "opening",
}

/** Form order: a refused save focuses the first of these that failed. */
export const ERROR_ORDER: (keyof DraftErrors)[] = [
  "name",
  "subregion",
  "state",
  "area",
  "plan",
  "openingDate",
]

const MIN_AREA = 150
const MAX_AREA = 5000

/** ISO days compare as text; the demo's today is the report date. */
const isAfterToday = (iso: string) => iso > REPORT_DATE

export function validateDraft(
  draft: StoreDraft,
  /** Folded names of every other store, so two never share one. */
  takenNames: Set<string>
): DraftErrors {
  const errors: DraftErrors = {}
  const name = draft.name.trim()
  if (!name) errors.name = "Give the store a name."
  else if (name.length > 40) errors.name = "Keep the name under 40 characters."
  else if (takenNames.has(foldText(name)))
    errors.name = "Another store already uses this name."
  // Each place must sit in the one above it; the state waits on its sub-region.
  if (!subregionsOf(draft.market).includes(draft.subregion))
    errors.subregion = "Pick a sub-region."
  else if (!statesOf(draft.market, draft.subregion).includes(draft.state))
    errors.state = `Pick a ${GEO[draft.market].stateNoun.toLowerCase()}.`
  const area = Number(draft.area)
  if (
    !draft.area.trim() ||
    !Number.isInteger(area) ||
    area < MIN_AREA ||
    area > MAX_AREA
  )
    errors.area = "Enter a whole number from 150 to 5,000 m²."
  // Optional: empty is no plan, otherwise any amount from zero up.
  const plan = draft.plan.trim()
  if (plan && !(Number.isFinite(Number(plan)) && Number(plan) >= 0))
    errors.plan = "Enter $0 or more, or leave it empty."
  const planned = draft.status === "Pre-opening"
  if (planned && !isAfterToday(draft.openingDate))
    errors.openingDate = `Pick a day after ${formatDate(REPORT_DATE)}.`
  else if (!planned && isAfterToday(draft.openingDate))
    errors.openingDate = `An open store opened on or before ${formatDate(REPORT_DATE)}.`
  return errors
}

/** One Select recipe for every enum: the trigger and rows draw the value face. */
function FaceSelect<T extends string>({
  id,
  label,
  value,
  options,
  face,
  onChange,
}: {
  id: string
  label: string
  value: T
  options: readonly T[]
  face: (value: T) => ReactNode
  onChange: (next: T) => void
}) {
  return (
    <Select
      value={value}
      items={options.map((option) => ({ value: option, label: option }))}
      onValueChange={(next) => {
        const match = options.find((option) => option === next)
        if (match) onChange(match)
      }}
    >
      <SelectTrigger id={id} aria-label={label} className="w-full">
        <SelectValue>{(current: T) => face(current)}</SelectValue>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {face(option)}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

/** A place picker over the names its parent allows; empty until picked. */
function PlaceSelect({
  id,
  value,
  options,
  placeholder,
  invalid,
  onChange,
}: {
  id: string
  value: string
  options: string[]
  placeholder: string
  invalid: boolean
  onChange: (next: string) => void
}) {
  return (
    <Select
      value={value || null}
      items={options.map((option) => ({ value: option, label: option }))}
      onValueChange={(next) => {
        const match = options.find((option) => option === next)
        if (match) onChange(match)
      }}
    >
      <SelectTrigger
        id={id}
        disabled={options.length === 0}
        aria-invalid={invalid || undefined}
        className="w-full"
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

/** Three option cards: the format sets the range, the margin and the band. */
function FormatCards({
  idPrefix,
  value,
  onChange,
}: {
  idPrefix: string
  value: StoreFormat
  onChange: (format: StoreFormat) => void
}) {
  return (
    <FieldSet>
      <FieldLegend variant="label">Format</FieldLegend>
      <RadioGroup
        value={value}
        onValueChange={(next) => {
          const match = FORMAT_ORDER.find((format) => format === next)
          if (match) onChange(match)
        }}
        className="grid gap-2 @md/field-group:grid-cols-3"
      >
        {FORMAT_ORDER.map((format) => {
          const id = `${idPrefix}-format-${format.toLowerCase()}`
          return (
            <FieldLabel key={format} htmlFor={id}>
              <Field orientation="horizontal" className="items-start">
                <FieldContent className="min-w-0 gap-0.5">
                  <FieldTitle className="[&_svg:not([class*=size-])]:size-4">
                    <span className="text-muted-foreground flex">
                      {FORMAT_DETAIL[format].icon}
                    </span>
                    {format}
                  </FieldTitle>
                  <FieldDescription className="text-xs">
                    {FORMAT_DETAIL[format].hint}
                  </FieldDescription>
                </FieldContent>
                <RadioGroupItem id={id} value={format} />
              </Field>
            </FieldLabel>
          )
        })}
      </RadioGroup>
    </FieldSet>
  )
}

/** A local calendar day for an ISO date, and back, with no timezone drift. */
const dayOf = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number)
  return new Date(year, month - 1, day)
}
const isoOf = (date: Date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-")

const TODAY = dayOf(REPORT_DATE)
const TOMORROW = new Date(
  TODAY.getFullYear(),
  TODAY.getMonth(),
  TODAY.getDate() + 1
)

/** A day picker that only offers the days the status allows. */
function OpeningDateField({
  id,
  value,
  planned,
  error,
  onChange,
}: {
  id: string
  value: string
  /** Pre-opening: a future day; otherwise the day the doors opened. */
  planned: boolean
  error?: string
  onChange: (iso: string) => void
}) {
  const [open, setOpen] = useState(false)
  const selected = dayOf(value)
  const hintId = `${id}-hint`

  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel id={`${id}-label`} htmlFor={id}>
        {planned ? "Opening Date" : "Opened On"}
      </FieldLabel>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              id={id}
              type="button"
              variant="outline"
              // Named by the label and its own text, so the day is read too.
              aria-labelledby={`${id}-label ${id}`}
              aria-invalid={error ? true : undefined}
              aria-describedby={hintId}
              className="w-full justify-between font-normal tabular-nums"
            />
          }
        >
          <span className="truncate">{formatDate(value)}</span>
          <span className="text-muted-foreground flex" data-icon="inline-end">
            {UI_ICONS.calendar}
          </span>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={selected}
            defaultMonth={selected}
            disabled={planned ? { before: TOMORROW } : { after: TODAY }}
            onSelect={(date: Date | undefined) => {
              if (!date) return
              onChange(isoOf(date))
              setOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
      {error ? (
        <FieldError id={hintId}>{error}</FieldError>
      ) : (
        <FieldDescription id={hintId} className="text-xs">
          {planned
            ? "The planned first trading day."
            : "The first trading day."}
        </FieldDescription>
      )}
    </Field>
  )
}

/** The row the grid will show and what the format earns on this floor. */
function StorePreview({
  values,
  band,
}: {
  values: StoreDraft
  band: FormatBand | null
}) {
  const area = Number(values.area)
  const sized =
    values.area.trim() !== "" &&
    Number.isInteger(area) &&
    area >= MIN_AREA &&
    area <= MAX_AREA
  const name = values.name.trim()

  return (
    <Frame dense spacing="sm" className="min-w-0">
      <FrameHeader>
        <FrameTitle>Preview</FrameTitle>
        <FrameDescription className="text-xs">
          The row as it reads in the grid
        </FrameDescription>
      </FrameHeader>
      <FramePanel className="flex min-w-0 items-center justify-between gap-4">
        <StoreRowFace
          name={
            <span
              className={
                name
                  ? "text-foreground min-w-0 truncate text-[13px] leading-5 font-medium"
                  : "text-muted-foreground min-w-0 truncate text-[13px] leading-5"
              }
            >
              {name || "Store name"}
            </span>
          }
          status={values.status}
          market={values.market}
          format={values.format}
        />
        <div aria-live="polite" className="flex shrink-0 flex-col items-end">
          <span className="text-foreground text-sm font-medium tabular-nums">
            {band && sized
              ? `${formatCompactCurrency(band.low * area)} to ${formatCompactCurrency(band.high * area)}`
              : "No projection"}
          </span>
          <span className="text-muted-foreground text-xs">
            {sized ? "Projected yearly sales" : "Enter a selling area"}
          </span>
        </div>
      </FramePanel>
      <FrameFooter className="text-muted-foreground text-xs tabular-nums">
        {band
          ? `${values.format} stores earn ${formatWholeCurrency(band.low)} to ${formatWholeCurrency(band.high)} per m² in a full year.`
          : `No full-year ${values.format.toLowerCase()} stores to project from.`}
      </FrameFooter>
    </Frame>
  )
}

export function StoreFormFields({
  idPrefix,
  values,
  errors,
  statuses = STATUS_ORDER,
  bands,
  onChange,
}: {
  idPrefix: string
  values: StoreDraft
  /** Shown only after a refused save; editing never nags before that. */
  errors: DraftErrors
  /** A store that has opened never returns to Pre-opening. */
  statuses?: readonly StoreStatus[]
  bands: Record<StoreFormat, FormatBand | null>
  onChange: (patch: Partial<StoreDraft>) => void
}) {
  // What the market calls its states labels the third picker.
  const stateNoun = GEO[values.market].stateNoun
  return (
    <FieldGroup>
      <FieldSet>
        <FieldLegend variant="label" className="text-muted-foreground text-xs">
          Store
        </FieldLegend>
        <FieldGroup className="gap-4">
          <Field data-invalid={errors.name ? true : undefined}>
            <FieldLabel htmlFor={`${idPrefix}-name`}>Name</FieldLabel>
            <Input
              id={`${idPrefix}-name`}
              value={values.name}
              placeholder="Boulder Pearl Street"
              autoComplete="off"
              aria-invalid={errors.name ? true : undefined}
              onChange={(event) => onChange({ name: event.target.value })}
            />
            {errors.name ? <FieldError>{errors.name}</FieldError> : null}
          </Field>
          <FormatCards
            idPrefix={idPrefix}
            value={values.format}
            onChange={(format) => onChange({ format })}
          />
        </FieldGroup>
      </FieldSet>

      <FieldSeparator />

      <FieldSet>
        <FieldLegend variant="label" className="text-muted-foreground text-xs">
          Location
        </FieldLegend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor={`${idPrefix}-market`}>Market</FieldLabel>
            <FaceSelect<CountryCode>
              id={`${idPrefix}-market`}
              label="Market"
              value={values.market}
              options={COUNTRY_ORDER}
              face={(code) => <CountryFace code={code} />}
              // A new market has its own places: both pickers start over.
              onChange={(market) =>
                onChange(
                  market === values.market
                    ? {}
                    : { market, subregion: "", state: "" }
                )
              }
            />
            <FieldDescription className="text-xs">
              Reports in {REGION_LABEL[COUNTRY_REGION[values.market]]}.
            </FieldDescription>
          </Field>
          <Field data-invalid={errors.subregion ? true : undefined}>
            <FieldLabel htmlFor={`${idPrefix}-${ERROR_FIELD.subregion}`}>
              Sub-region
            </FieldLabel>
            <PlaceSelect
              id={`${idPrefix}-${ERROR_FIELD.subregion}`}
              value={values.subregion}
              options={subregionsOf(values.market)}
              placeholder="Select sub-region"
              invalid={Boolean(errors.subregion)}
              onChange={(subregion) =>
                onChange(
                  subregion === values.subregion ? {} : { subregion, state: "" }
                )
              }
            />
            {errors.subregion ? (
              <FieldError>{errors.subregion}</FieldError>
            ) : null}
          </Field>
          <Field data-invalid={errors.state ? true : undefined}>
            <FieldLabel htmlFor={`${idPrefix}-${ERROR_FIELD.state}`}>
              {stateNoun}
            </FieldLabel>
            <PlaceSelect
              id={`${idPrefix}-${ERROR_FIELD.state}`}
              value={values.state}
              options={statesOf(values.market, values.subregion)}
              placeholder={
                values.subregion
                  ? `Select ${stateNoun.toLowerCase()}`
                  : "Pick a sub-region first"
              }
              invalid={Boolean(errors.state)}
              onChange={(state) => onChange({ state })}
            />
            {errors.state ? <FieldError>{errors.state}</FieldError> : null}
          </Field>
          <Field data-invalid={errors.area ? true : undefined}>
            <div className="flex items-center gap-1">
              <FieldLabel htmlFor={`${idPrefix}-area`}>Selling Area</FieldLabel>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="About Selling Area"
                        // Negative margin: the 24px hit area never grows the label row.
                        className="text-muted-foreground -my-2"
                      />
                    }
                  >
                    {UI_ICONS.info}
                  </TooltipTrigger>
                  <TooltipContent>
                    Trading floor only; stockroom and offices excluded.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            <InputGroup>
              <InputGroupInput
                id={`${idPrefix}-area`}
                type="number"
                inputMode="numeric"
                min={MIN_AREA}
                max={MAX_AREA}
                step={10}
                value={values.area}
                aria-invalid={errors.area ? true : undefined}
                className="tabular-nums"
                onChange={(event) => onChange({ area: event.target.value })}
              />
              <InputGroupAddon align="inline-end">
                <InputGroupText>m²</InputGroupText>
              </InputGroupAddon>
            </InputGroup>
            {errors.area ? <FieldError>{errors.area}</FieldError> : null}
          </Field>
        </div>
      </FieldSet>

      <FieldSeparator />

      <FieldSet>
        <FieldLegend variant="label" className="text-muted-foreground text-xs">
          Operations
        </FieldLegend>
        <FieldGroup className="gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`${idPrefix}-manager`}>Manager</FieldLabel>
              <FaceSelect<string>
                id={`${idPrefix}-manager`}
                label="Manager"
                value={values.managerId}
                options={MANAGERS.map((manager) => manager.id)}
                face={(managerId) => <ManagerFace managerId={managerId} />}
                onChange={(managerId) => onChange({ managerId })}
              />
            </Field>
            <Field data-invalid={errors.plan ? true : undefined}>
              <FieldLabel htmlFor={`${idPrefix}-${ERROR_FIELD.plan}`}>
                FY26 Plan
              </FieldLabel>
              <InputGroup>
                <InputGroupAddon align="inline-start">
                  <InputGroupText>$</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  id={`${idPrefix}-${ERROR_FIELD.plan}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={10000}
                  value={values.plan}
                  placeholder="No plan"
                  aria-invalid={errors.plan ? true : undefined}
                  aria-describedby={`${idPrefix}-plan-hint`}
                  className="tabular-nums"
                  onChange={(event) => onChange({ plan: event.target.value })}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupText>USD</InputGroupText>
                </InputGroupAddon>
              </InputGroup>
              {errors.plan ? (
                <FieldError id={`${idPrefix}-plan-hint`}>
                  {errors.plan}
                </FieldError>
              ) : (
                <FieldDescription
                  id={`${idPrefix}-plan-hint`}
                  className="text-xs"
                >
                  Optional net sales target for the year.
                </FieldDescription>
              )}
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`${idPrefix}-status`}>Status</FieldLabel>
              <FaceSelect<StoreStatus>
                id={`${idPrefix}-status`}
                label="Status"
                value={values.status}
                options={statuses}
                face={(status) => <StatusFace status={status} />}
                onChange={(status) => {
                  // A date the new status cannot hold moves to one it can.
                  const planned = status === "Pre-opening"
                  const fits = planned === isAfterToday(values.openingDate)
                  onChange(
                    fits
                      ? { status }
                      : {
                          status,
                          openingDate: planned
                            ? NEW_STORE_OPENING
                            : REPORT_DATE,
                        }
                  )
                }}
              />
            </Field>
            <OpeningDateField
              id={`${idPrefix}-${ERROR_FIELD.openingDate}`}
              value={values.openingDate}
              planned={values.status === "Pre-opening"}
              error={errors.openingDate}
              onChange={(openingDate) => onChange({ openingDate })}
            />
          </div>
        </FieldGroup>
      </FieldSet>

      <StorePreview values={values} band={bands[values.format]} />
    </FieldGroup>
  )
}