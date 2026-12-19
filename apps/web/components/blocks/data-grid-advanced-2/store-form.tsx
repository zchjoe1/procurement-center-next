import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import {
  SheetClose,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"

import {
  draftOf,
  foldText,
  NEW_STORE_DRAFT,
  STATUS_ORDER,
  type StoreDraft,
  type StoreFormat,
} from "./data"
import { UI_ICONS } from "./icons"
import {
  ERROR_FIELD,
  ERROR_ORDER,
  StoreFormFields,
  validateDraft,
  type DraftErrors,
} from "./store-form-fields"
import { formatDate, type FormatBand, type StoreRecord } from "./store-metrics"

export const FORM_ID = "data-grid-advanced-2-store-form"
export const ID_PREFIX = "dga2-store"
export const NAME_FIELD = `#${ID_PREFIX}-name`

/** The floating inset shell: a full-height card held off every edge. */
export const SHEET_SHELL =
  "inset-y-4 right-4 left-auto flex h-[calc(100svh-2rem)] w-[min(36rem,calc(100vw-2rem))] max-w-none flex-col gap-0 overflow-hidden rounded-xl p-0 outline-none"

/** Pinned under the scrolling body; px-5 keeps it on the band's spine. */
export const SHEET_FOOTER =
  "bg-muted flex shrink-0 items-center gap-2 border-t px-5 py-3"

/** Only the body scrolls; header band, tabs and footer stay put. */
export const SHEET_BODY =
  "scroll-fade-y no-scrollbar min-h-0 flex-1 scroll-py-10 overflow-y-auto"

/** A store that has opened can refit or trade, never go back to Pre-opening. */
const OPENED_STATUSES = STATUS_ORDER.filter(
  (status) => status !== "Pre-opening"
)

export interface StoreFormActions {
  onCreate: (draft: StoreDraft) => void
  onSave: (store: StoreRecord, draft: StoreDraft) => void
  onCancelEdit: (store: StoreRecord) => void
}

export function StoreForm({
  store,
  names,
  bands,
  actions,
}: {
  /** null is New Store; a record is Edit Store. */
  store: StoreRecord | null
  /** Folded names of every store, for the duplicate-name check. */
  names: Set<string>
  bands: Record<StoreFormat, FormatBand | null>
  actions: StoreFormActions
}) {
  const [values, setValues] = useState<StoreDraft>(
    store ? draftOf(store) : NEW_STORE_DRAFT
  )
  // Errors stay hidden until a save is refused; editing never nags before.
  const [attempted, setAttempted] = useState(false)
  const bodyRef = useRef<HTMLDivElement>(null)
  const takenNames = useMemo(() => {
    if (!store) return names
    const others = new Set(names)
    others.delete(foldText(store.name))
    return others
  }, [names, store])
  const errors: DraftErrors = attempted ? validateDraft(values, takenNames) : {}

  // Edit opens from the view inside an open sheet, where initialFocus never
  // runs again; the form takes focus itself so it is not dropped on the page.
  useEffect(() => {
    bodyRef.current
      ?.querySelector<HTMLElement>(NAME_FIELD)
      ?.focus({ preventScroll: true })
  }, [])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const found = validateDraft(values, takenNames)
    const first = ERROR_ORDER.find((key) => found[key])
    if (first) {
      setAttempted(true)
      bodyRef.current
        ?.querySelector<HTMLElement>(`#${ID_PREFIX}-${ERROR_FIELD[first]}`)
        ?.focus()
      return
    }
    if (store) actions.onSave(store, values)
    else actions.onCreate(values)
  }

  return (
    <>
      {/* Header band */}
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
          <div className="flex flex-col gap-5 px-5 py-5">
            <StoreFormFields
              idPrefix={ID_PREFIX}
              values={values}
              errors={errors}
              statuses={store?.opened ? OPENED_STATUSES : STATUS_ORDER}
              bands={bands}
              onChange={(patch) =>
                setValues((current) => ({ ...current, ...patch }))
              }
            />
          </div>
        </div>

        <div className={SHEET_FOOTER}>
          {store ? (
            <Button
              type="button"
              variant="ghost"
              className="me-auto"
              onClick={() => actions.onCancelEdit(store)}
            >
              Back
            </Button>
          ) : (
            // The opening stays in view while the body scrolls.
            <p
              aria-live="polite"
              className="text-muted-foreground me-auto min-w-0 truncate text-xs tabular-nums"
            >
              {values.status === "Pre-opening" ? "Opens" : "Opened"}{" "}
              {formatDate(values.openingDate)}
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