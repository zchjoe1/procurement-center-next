import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Ref,
  type RefObject,
} from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"
import { Controller, useForm } from "react-hook-form"

import { Button } from "@/components/ui/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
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

import { CopyToken } from "./copy-token"
import {
  EXPIRY_OPTIONS,
  PAYEE_LIST_CONFIG,
  payeeName,
  PERSON_BY_ID,
  type PayeeEntry,
  type PayeeListId,
} from "./data"
import type { EntryPatch, FirewallActions } from "./firewall"
import { type LogEntry } from "./firewall-engine"
import {
  firstName,
  formatAgo,
  formatFull,
  formatIn,
  plural,
} from "./firewall-format"
import { editEntrySchema, type EditEntryValues } from "./form-schemas"
import { LIST_ICONS, UI_ICONS } from "./icons"
import { expiryOf, ListChoice } from "./payee-lists-frame"
import {
  FactGroup,
  FIELD_LABEL_LINE,
  SampledList,
  SHEET_FOOTER,
  SHEET_SHELL,
} from "./sheet-parts"
import { DotSeparator, PersonFace } from "./value-faces"

/**
 * A list entry read whole, and its form. The block lists an entry as a row
 * and changes it from the row's menu, one field at a time; it ships no sheet
 * for one. This is the rule sheet's shell and parts on an entry.
 */
export type EntrySheetState = {
  mode: "view" | "edit"
  entryId: string | null
  /** Set when the form came from the view: Save and Cancel go back there. */
  fromView?: boolean
  /** Bumped on every open, so each open seeds a fresh form. */
  session: number
}

const NOTE_ID = "devops-4-entry-edit-note"
const FORM_ID = "devops-4-entry-edit-form"

/** A title row takes the outline family, as a rule's action does. */
const LIST_HEADING = {
  blocklist: "destructive-outline",
  allowlist: "success-outline",
} as const

/** The lists are read before any rule, so an entry decides alone. */
const LIST_EFFECT: Record<PayeeListId, string> = {
  blocklist: "Every action that pays it is blocked, before any rule",
  allowlist: "Every action that pays it is allowed, before any rule",
}

function EntryBand({ entry, now }: { entry: PayeeEntry; now: number }) {
  return (
    <div className="flex shrink-0 flex-col gap-1 border-b px-5 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <CopyToken key={entry.id} value={entry.payee} label="payee ID" />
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
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <SheetTitle className="min-w-0 truncate">
          {payeeName(entry.payee)}
        </SheetTitle>
        <Badge variant={LIST_HEADING[entry.list]}>
          {LIST_ICONS[entry.list]}
          {PAYEE_LIST_CONFIG[entry.list].label}
        </Badge>
      </div>
      <SheetDescription>
        <span className="flex min-w-0 flex-wrap items-center gap-1.5 tabular-nums">
          {`Added by ${firstName(PERSON_BY_ID[entry.addedBy].name)} ${formatAgo(entry.addedAt, now)}`}
          <DotSeparator />
          {expiryOf(entry, now)}
        </span>
      </SheetDescription>
    </div>
  )
}

// ── View: an entry read, with Edit and Remove under it ──

function EntryView({
  entry,
  log,
  now,
  actions,
  editRef,
  onEdit,
}: {
  entry: PayeeEntry
  log: LogEntry[]
  now: number
  actions: FirewallActions
  /** Focus lands here when the form hands the sheet back. */
  editRef: Ref<HTMLButtonElement>
  onEdit: () => void
}) {
  const matches = useMemo(
    () =>
      log.filter(
        (item) => item.matched?.kind === "list" && item.matched.id === entry.id
      ),
    [log, entry.id]
  )

  return (
    <>
      <EntryBand entry={entry} now={now} />
      <div className="no-scrollbar min-h-0 flex-1 scroll-fade-y scroll-py-10 overflow-y-auto">
        <div className="flex flex-col gap-5 px-5 py-5">
          <FactGroup
            title="Entry"
            facts={[
              {
                label: "Note",
                value: (
                  <span className="min-w-0 text-pretty">{entry.note}</span>
                ),
              },
              {
                label: "List",
                value: (
                  <span className="flex min-w-0 items-center gap-2 [&_svg:not([class*=size-])]:size-4">
                    <span className="flex shrink-0 text-muted-foreground">
                      {LIST_ICONS[entry.list]}
                    </span>
                    <span className="truncate">
                      {PAYEE_LIST_CONFIG[entry.list].label}
                    </span>
                  </span>
                ),
              },
              {
                label: "Effect",
                value: (
                  <span className="min-w-0 text-pretty">
                    {LIST_EFFECT[entry.list]}
                  </span>
                ),
              },
              {
                label: "Expires",
                value:
                  entry.expiresAt === null ? (
                    "Never"
                  ) : (
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2 tabular-nums">
                      {formatFull(entry.expiresAt)}
                      <span className="text-muted-foreground">
                        {formatIn(entry.expiresAt, now)}
                      </span>
                    </span>
                  ),
              },
              {
                label: "Added by",
                value: <PersonFace personId={entry.addedBy} />,
              },
              {
                label: "Added",
                value: (
                  <span className="tabular-nums">
                    {formatFull(entry.addedAt)}
                  </span>
                ),
              },
            ]}
          />

          <SampledList
            heading={`In the sampled log, ${plural(matches.length, "action")}`}
            label="Decided actions"
            matches={matches}
            empty={{
              title: "No Sampled Actions",
              description: "Nothing in the last half hour paid this payee.",
            }}
            onShowInLog={() => actions.showEntryMatches(entry.id)}
          />
        </div>
      </div>

      {/* The rule sheet's footer: the destructive action apart, the next
          step last. */}
      <div className={SHEET_FOOTER}>
        <Button
          type="button"
          variant="destructive"
          onClick={(event) =>
            actions.requestRemoveEntry(entry.id, event.currentTarget)
          }
        >
          {UI_ICONS.trash}
          Remove
        </Button>
        <div className="ms-auto flex items-center gap-2">
          <SheetClose render={<Button type="button" variant="outline" />}>
            Done
          </SheetClose>
          <Button ref={editRef} type="button" onClick={onEdit}>
            {UI_ICONS.edit}
            Edit Entry
          </Button>
        </div>
      </div>
    </>
  )
}

// ── Form: the list, the note and the expiry; the payee is the entry ──

function EntryForm({
  entry,
  now,
  actions,
  onClose,
  onBack,
}: {
  entry: PayeeEntry
  now: number
  actions: FirewallActions
  onClose: () => void
  /** Set when the form came from the view: Save and Cancel go back there. */
  onBack?: () => void
}) {
  // React Hook Form with the schema's resolver, shadcn's form pattern: it
  // validates on submit and then on every change, and moves focus to the
  // first field it refuses.
  const form = useForm<EditEntryValues>({
    resolver: zodResolver(editEntrySchema),
    defaultValues: {
      list: entry.list,
      note: entry.note,
      expiry: entry.expiresAt === null ? "never" : "current",
    },
  })
  const { isDirty } = form.formState

  const expiryItems = [
    ...(entry.expiresAt === null
      ? []
      : [
          {
            value: "current" as const,
            label: `As set, ${formatIn(entry.expiresAt, now)}`,
          },
        ]),
    ...EXPIRY_OPTIONS,
  ]

  const submit = form.handleSubmit((values) => {
    const ms = EXPIRY_OPTIONS.find((item) => item.value === values.expiry)?.ms
    const saved: EntryPatch = {
      list: values.list,
      note: values.note,
      expiresAt:
        values.expiry === "current" ? entry.expiresAt : ms ? now + ms : null,
    }
    actions.saveEntry(entry.id, saved)
    if (onBack) onBack()
    else onClose()
  })

  return (
    <>
      <EntryBand entry={entry} now={now} />
      <div className="no-scrollbar min-h-0 flex-1 scroll-fade-y scroll-py-10 overflow-y-auto">
        <form
          id={FORM_ID}
          noValidate
          onSubmit={submit}
          className="flex flex-col px-5 py-5"
        >
          <FieldGroup className="gap-4">
            <Controller
              name="list"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel>List</FieldLabel>
                  <ListChoice value={field.value} onChange={field.onChange} />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <Controller
              name="note"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={NOTE_ID}>Note</FieldLabel>
                  <Input
                    {...field}
                    id={NOTE_ID}
                    autoComplete="off"
                    placeholder="Why it is listed"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <Controller
              name="expiry"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="devops-4-entry-edit-expiry">
                    Expires
                  </FieldLabel>
                  <Select
                    name={field.name}
                    value={field.value}
                    items={expiryItems}
                    onValueChange={(next) => {
                      const option = expiryItems.find(
                        (item) => item.value === next
                      )
                      if (option) field.onChange(option.value)
                    }}
                  >
                    <SelectTrigger
                      id="devops-4-entry-edit-expiry"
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
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </FieldGroup>
        </form>
      </div>

      <div className={SHEET_FOOTER}>
        <Button
          type="button"
          variant="destructive"
          onClick={(event) =>
            actions.requestRemoveEntry(entry.id, event.currentTarget)
          }
        >
          {UI_ICONS.trash}
          Remove
        </Button>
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
          <Button type="submit" form={FORM_ID} disabled={!isDirty}>
            {UI_ICONS.check}
            Save Entry
          </Button>
        </div>
      </div>
    </>
  )
}

export function EntrySheet({
  sheet,
  entry,
  open,
  onOpenChange,
  onSheetChange,
  log,
  now,
  actions,
  returnFocusRef,
}: {
  sheet: EntrySheetState
  /** The entry viewed or edited; null once it is removed. */
  entry: PayeeEntry | null
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The view asks for its form, and the form for its view back. */
  onSheetChange: (sheet: EntrySheetState) => void
  log: LogEntry[]
  now: number
  actions: FirewallActions
  returnFocusRef: RefObject<HTMLElement | null>
}) {
  const popupRef = useRef<HTMLDivElement>(null)
  const editRef = useRef<HTMLButtonElement>(null)
  // Holds the last entry so the exit animation keeps its content after a
  // removal.
  const [shown, setShown] = useState(entry)
  if (entry && entry !== shown) setShown(entry)
  const current = entry ?? shown

  // As in the rule sheet: the view and its form replace each other in an
  // open sheet, and focus follows, onto Note going in and Edit Entry back.
  const mode = sheet.mode
  const previous = useRef({ mode, open })
  useEffect(() => {
    const was = previous.current
    previous.current = { mode, open }
    if (!open || !was.open || was.mode === mode) return
    if (mode === "view") editRef.current?.focus()
    else popupRef.current?.querySelector<HTMLElement>(`#${NOTE_ID}`)?.focus()
  }, [mode, open])

  const key = `${sheet.mode}-${sheet.entryId}-${sheet.session}`

  return (
    // Mounted closed and driven by a boolean, so the first open animates.
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        ref={popupRef}
        side="right"
        showCloseButton={false}
        // A view focuses the panel, so no tooltip pops; a form its note.
        initialFocus={() =>
          (sheet.mode === "edit"
            ? popupRef.current?.querySelector<HTMLElement>(`#${NOTE_ID}`)
            : popupRef.current) ?? true
        }
        finalFocus={() => {
          const node = returnFocusRef.current
          return node?.isConnected ? node : true
        }}
        className={cn(SHEET_SHELL, FIELD_LABEL_LINE)}
      >
        {current === null ? (
          <SheetTitle className="sr-only">Entry</SheetTitle>
        ) : sheet.mode === "view" ? (
          <EntryView
            key={key}
            entry={current}
            log={log}
            now={now}
            actions={actions}
            editRef={editRef}
            onEdit={() =>
              onSheetChange({ ...sheet, mode: "edit", fromView: true })
            }
          />
        ) : (
          <EntryForm
            key={key}
            entry={current}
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
