import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react"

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
  InputGroupText,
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
  SheetClose,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"

import {
  COUNTRY_ORDER,
  COUNTRY_REGION,
  draftOf,
  foldText,
  FORMAT_ORDER,
  FY_LABEL,
  MANAGERS,
  NEW_STORE_DRAFT,
  REGION_LABEL,
  STATUS_ORDER,
  type Store,
  type StoreDraft,
  type StoreStatus,
} from "./data"
import { formatCompactMoney } from "./format"
import { UI_ICONS } from "./icons"
import { CountryFace, ManagerFace, StatusFace } from "./value-faces"

export const FORM_ID = "data-grid-advanced-16-store-form"
const ID_PREFIX = "dga16-store"
export const NAME_FIELD = `#${ID_PREFIX}-name`

/** The floating inset shell: a full-height panel held off every edge. */
export const SHEET_SHELL =
  "inset-y-4 right-4 left-auto flex h-[calc(100svh-2rem)] w-[min(36rem,calc(100vw-2rem))] max-w-none flex-col gap-0 overflow-hidden rounded-xl p-0 outline-none"

/** Pinned under the scrolling body; px-5 keeps it on the band's spine. */
export const SHEET_FOOTER =
  "bg-muted flex shrink-0 items-center gap-2 border-t px-5 py-3"

/** Only the body scrolls; header band, tabs and footer stay put. */
export const SHEET_BODY =
  "scroll-fade-y no-scrollbar min-h-0 flex-1 scroll-py-10 overflow-y-auto"

type DraftErrors = Partial<Record<"name" | "goal", string>>

const ERROR_ORDER = ["name", "goal"] as const

function validate(draft: StoreDraft, taken: Set<string>): DraftErrors {
  const errors: DraftErrors = {}
  const name = draft.name.trim()
  if (!name) errors.name = "Name the store."
  else if (taken.has(foldText(name)))
    errors.name = "Another store has this name."
  const goal = draft.goal.trim()
  if (goal && (!/^\d+$/.test(goal) || Number(goal) <= 0)) {
    errors.goal = "Enter a whole number of dollars, or leave it empty."
  }
  return errors
}

/** One Select recipe for every enum: the trigger and rows draw the face. */
function FaceSelect<T extends string>({
  id,
  value,
  options,
  face,
  onChange,
}: {
  id: string
  value: T
  options: readonly { value: T; label: string }[]
  face: (value: T) => ReactNode
  onChange: (next: T) => void
}) {
  return (
    <Select
      value={value}
      items={options}
      onValueChange={(next) => {
        const match = options.find((option) => option.value === next)
        if (match) onChange(match.value)
      }}
    >
      <SelectTrigger id={id} className="w-full">
        <SelectValue>{(current: T) => face(current)}</SelectValue>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {face(option.value)}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

const MARKET_OPTIONS = COUNTRY_ORDER.map((code) => ({
  value: code,
  label: code,
}))
const FORMAT_OPTIONS = FORMAT_ORDER.map((format) => ({
  value: format,
  label: format,
}))
const MANAGER_OPTIONS = MANAGERS.map((manager) => ({
  value: manager.id,
  label: manager.name,
}))

/** The lifecycle: a store with sales trades or refits; one without sales
 *  is still opening or opens now. */
function statusesFor(store: Store | null): StoreStatus[] {
  const traded = store?.months.some((month) => month !== null) ?? false
  return traded
    ? STATUS_ORDER.filter((status) => status !== "Pre-opening")
    : STATUS_ORDER.filter((status) => status !== "Refit")
}

export interface StoreFormActions {
  onCreate: (draft: StoreDraft) => void
  onSave: (store: Store, draft: StoreDraft) => void
  /** Edit opened from the view goes back to it. */
  onBack: (store: Store) => void
}

export function StoreForm({
  store,
  names,
  fromView,
  actions,
}: {
  /** null is New Store; a record is Edit Store. */
  store: Store | null
  /** Folded names of every store, for the duplicate check. */
  names: Set<string>
  fromView: boolean
  actions: StoreFormActions
}) {
  const [values, setValues] = useState<StoreDraft>(
    store ? draftOf(store) : NEW_STORE_DRAFT
  )
  // Errors stay hidden until a save is refused; editing never nags before.
  const [attempted, setAttempted] = useState(false)
  const bodyRef = useRef<HTMLDivElement>(null)
  const taken = new Set(names)
  if (store) taken.delete(foldText(store.name))
  const errors = attempted ? validate(values, taken) : {}
  const patch = (next: Partial<StoreDraft>) =>
    setValues((current) => ({ ...current, ...next }))

  // Edit opens inside an open sheet, where initialFocus never runs again.
  useEffect(() => {
    bodyRef.current
      ?.querySelector<HTMLElement>(NAME_FIELD)
      ?.focus({ preventScroll: true })
  }, [])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const found = validate(values, taken)
    const first = ERROR_ORDER.find((key) => found[key])
    if (first) {
      setAttempted(true)
      bodyRef.current
        ?.querySelector<HTMLElement>(`#${ID_PREFIX}-${first}`)
        ?.focus()
      return
    }
    if (store) actions.onSave(store, values)
    else actions.onCreate(values)
  }

  const goal = Number(values.goal.trim())
  return (
    <>
      <div className="flex shrink-0 flex-col border-b px-5 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <SheetTitle className="min-w-0 text-lg">
            {store ? "Edit Store" : "New Store"}
          </SheetTitle>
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
        <SheetDescription className="mt-1">
          {store ? (
            <span className="font-mono text-xs">{store.id}</span>
          ) : (
            "No sales until the doors open."
          )}
        </SheetDescription>
      </div>

      <form
        id={FORM_ID}
        noValidate
        onSubmit={handleSubmit}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div ref={bodyRef} className={SHEET_BODY}>
          <FieldGroup className="gap-5 px-5 py-5">
            <Field data-invalid={errors.name ? true : undefined}>
              <FieldLabel htmlFor={`${ID_PREFIX}-name`}>Name</FieldLabel>
              <Input
                id={`${ID_PREFIX}-name`}
                value={values.name}
                placeholder="Boulder Pearl Street"
                autoComplete="off"
                aria-invalid={errors.name ? true : undefined}
                onChange={(event) => patch({ name: event.target.value })}
              />
              {errors.name ? <FieldError>{errors.name}</FieldError> : null}
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor={`${ID_PREFIX}-market`}>Market</FieldLabel>
                <FaceSelect
                  id={`${ID_PREFIX}-market`}
                  value={values.market}
                  options={MARKET_OPTIONS}
                  face={(code) => <CountryFace code={code} />}
                  onChange={(market) => patch({ market })}
                />
                <FieldDescription className="text-xs">
                  Reports in {REGION_LABEL[COUNTRY_REGION[values.market]]}.
                </FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor={`${ID_PREFIX}-format`}>Format</FieldLabel>
                <FaceSelect
                  id={`${ID_PREFIX}-format`}
                  value={values.format}
                  options={FORMAT_OPTIONS}
                  face={(format) => format}
                  onChange={(format) => patch({ format })}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`${ID_PREFIX}-status`}>Status</FieldLabel>
                <FaceSelect
                  id={`${ID_PREFIX}-status`}
                  value={values.status}
                  options={statusesFor(store).map((status) => ({
                    value: status,
                    label: status,
                  }))}
                  face={(status) => <StatusFace status={status} />}
                  onChange={(status) => patch({ status })}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`${ID_PREFIX}-manager`}>
                  Manager
                </FieldLabel>
                <FaceSelect
                  id={`${ID_PREFIX}-manager`}
                  value={values.managerId}
                  options={MANAGER_OPTIONS}
                  face={(id) => <ManagerFace managerId={id} />}
                  onChange={(managerId) => patch({ managerId })}
                />
              </Field>
            </div>
            <Field data-invalid={errors.goal ? true : undefined}>
              <FieldLabel htmlFor={`${ID_PREFIX}-goal`}>
                {FY_LABEL} Sales Goal
              </FieldLabel>
              <InputGroup>
                <InputGroupAddon align="inline-start">
                  <InputGroupText>$</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  id={`${ID_PREFIX}-goal`}
                  inputMode="numeric"
                  value={values.goal}
                  placeholder="3200000"
                  aria-invalid={errors.goal ? true : undefined}
                  className="tabular-nums"
                  onChange={(event) =>
                    patch({ goal: event.target.value.replace(/[,\s]/g, "") })
                  }
                />
              </InputGroup>
              {errors.goal ? (
                <FieldError>{errors.goal}</FieldError>
              ) : (
                <FieldDescription className="text-xs">
                  Net sales for Nov to Oct; pace follows the seasonal mix.
                </FieldDescription>
              )}
            </Field>
          </FieldGroup>
        </div>

        <div className={SHEET_FOOTER}>
          {store && fromView ? (
            <Button
              type="button"
              variant="outline"
              className="me-auto"
              onClick={() => actions.onBack(store)}
            >
              Back
            </Button>
          ) : (
            <p
              aria-live="polite"
              className="text-muted-foreground me-auto min-w-0 truncate text-xs tabular-nums"
            >
              {goal > 0 ? `Goal ${formatCompactMoney(goal)}` : "No goal yet"}
            </p>
          )}
          <SheetClose render={<Button type="button" variant="outline" />}>
            Cancel
          </SheetClose>
          <Button type="submit">
            {store ? null : UI_ICONS.plus}
            {store ? "Save Changes" : "Create Store"}
          </Button>
        </div>
      </form>
    </>
  )
}