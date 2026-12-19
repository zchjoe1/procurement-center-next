"use client"

import { useEffect, type ReactNode, type RefObject } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from "@/components/reui/number-field"
import { cn } from "cn"
import { Controller, useForm, useWatch, type Control } from "react-hook-form"

import { Button } from "@/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"

import {
  ACTORS,
  CURRENT_REVIEWER,
  ENTITY_BOOKS,
  ENV_LABEL,
  GL_ACCOUNTS,
  type AuditEvent,
  type Environment,
} from "./data"
import {
  blankDraft,
  draftOf,
  entrySchema,
  isGlAccount,
  needsSignOff,
  signOffIn,
  type EntryDraft,
  type EntryField,
} from "./entry-draft"
import { UI_ICONS } from "./icons"
import { FIELD_LABEL_LINE } from "./value-faces"

/** A number field's figure at the Input's size: 14px on a phone, 12px from
 *  md, as Budgets' (2026-11-17, standard type in every sheet). The CLI's
 *  NumberField sets 14px at every width, beside 12px inputs and selects. */
const NUMBER_TEXT = "tabular-nums md:text-xs/relaxed"

const id = (field: EntryField | "form") => `entry-${field}`

/** "£19,685": the sign-off line in an entity's own currency. */
const wholeMoney = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount)

const ACCOUNT_ITEMS = GL_ACCOUNTS.map((account) => ({
  value: account,
  label: account,
}))

const ENTITIES = Object.keys(ENV_LABEL) as Environment[]
const ENTITY_ITEMS = ENTITIES.map((entity) => ({
  value: entity,
  label: ENV_LABEL[entity],
}))

const isEntity = (value: unknown): value is Environment =>
  typeof value === "string" && value in ENV_LABEL

/** A section of the form, titled as the view's fact groups are. */
function FormSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      <FieldGroup className="gap-4">{children}</FieldGroup>
    </section>
  )
}

function AccountField({
  control,
  name,
  label,
  triggerRef,
}: {
  control: Control<EntryDraft>
  name: "debit" | "credit"
  label: string
  triggerRef?: RefObject<HTMLButtonElement | null>
}) {
  return (
    <Controller
      name={name}
      control={control}
      // The credit is checked against the debit, so a new debit checks it
      // again once a save has been refused.
      rules={name === "debit" ? { deps: ["credit"] } : undefined}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={id(name)}>{label}</FieldLabel>
          <Select
            name={field.name}
            value={field.value || null}
            items={ACCOUNT_ITEMS}
            onValueChange={(next) => {
              if (isGlAccount(next)) field.onChange(next)
            }}
          >
            <SelectTrigger
              // The form's focus on a refused save, and the sheet's on open.
              ref={(node) => {
                field.ref(node)
                if (triggerRef) triggerRef.current = node
              }}
              id={id(name)}
              className="w-full"
              aria-invalid={fieldState.invalid}
            >
              <SelectValue placeholder="Pick an account" />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              <SelectGroup>
                {GL_ACCOUNTS.map((account) => (
                  <SelectItem key={account} value={account}>
                    {account}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
        </Field>
      )}
    />
  )
}

/**
 * The entry sheet as a form: a new manual journal, or an entry's journal
 * edited. One debit, one credit, one amount, booked to an entity and its cost
 * center, with the memo that becomes the entry's summary. React Hook Form
 * with the schema's resolver, shadcn's form pattern: errors stay hidden until
 * a save is refused, then follow each change, and the refused save focuses
 * the first bad field.
 */
export function EntryForm({
  event,
  entryNumber,
  firstFieldRef,
  onSave,
  onCancel,
  onClose,
}: {
  /** The entry to edit, or null for a new one. */
  event: AuditEvent | null
  /** The number a new entry will take. */
  entryNumber: number
  /** Debit's trigger: the sheet focuses it as the form opens. */
  firstFieldRef: RefObject<HTMLButtonElement | null>
  onSave: (draft: EntryDraft) => void
  /** Back to the view when editing; closes the sheet for a new entry. */
  onCancel: () => void
  onClose: () => void
}) {
  const form = useForm<EntryDraft>({
    resolver: zodResolver(entrySchema),
    defaultValues: event ? draftOf(event) : blankDraft(),
  })
  const [amount, entity] = useWatch({
    control: form.control,
    name: ["amount", "entity"],
  })
  const books = ENTITY_BOOKS[entity]
  const heldForSignOff = amount !== null && needsSignOff(amount, entity)

  // Opened from a view inside an open sheet, the sheet's initialFocus never
  // runs again, so the form takes the focus itself.
  useEffect(() => {
    firstFieldRef.current?.focus({ preventScroll: true })
  }, [firstFieldRef])

  const entry = event?.journal?.entry ?? `JE-${entryNumber}`
  const poster = ACTORS[event?.actorId ?? CURRENT_REVIEWER].name

  return (
    <>
      <div className="flex shrink-0 flex-col gap-1 border-b px-5 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground tabular-nums">
            {entry}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="-me-1 shrink-0"
            onClick={onClose}
          >
            {UI_ICONS.close}
            <span className="sr-only">Close</span>
          </Button>
        </div>
        <SheetTitle>{event ? "Edit Entry" : "New Entry"}</SheetTitle>
        <SheetDescription>
          {event
            ? `A manual journal ${poster} posted. Its lines, books and memo change; who posted it and when stay.`
            : `A manual journal, posted as ${poster} from the web app.`}
        </SheetDescription>
      </div>

      <form
        id={id("form")}
        noValidate
        onSubmit={form.handleSubmit((values) => onSave(values))}
        className={cn("flex min-h-0 flex-1 flex-col", FIELD_LABEL_LINE)}
      >
        <div className="no-scrollbar min-h-0 flex-1 scroll-fade-y overflow-y-auto">
          <div className="flex flex-col gap-6 px-5 py-5">
            <FormSection title="Lines">
              <AccountField
                control={form.control}
                name="debit"
                label="Debit"
                triggerRef={firstFieldRef}
              />
              <AccountField
                control={form.control}
                name="credit"
                label="Credit"
              />
              <Controller
                name="amount"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={id("amount")}>Amount</FieldLabel>
                    <NumberField
                      id={id("amount")}
                      value={field.value}
                      min={0}
                      step={100}
                      format={{
                        style: "currency",
                        currency: books.currency,
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      }}
                      onValueChange={(next: number | null) =>
                        field.onChange(next)
                      }
                    >
                      <NumberFieldGroup aria-invalid={fieldState.invalid}>
                        <NumberFieldDecrement />
                        <NumberFieldInput
                          ref={field.ref}
                          className={NUMBER_TEXT}
                          aria-invalid={fieldState.invalid}
                        />
                        <NumberFieldIncrement />
                      </NumberFieldGroup>
                    </NumberField>
                    {fieldState.invalid ? (
                      <FieldError errors={[fieldState.error]} />
                    ) : (
                      <FieldDescription>
                        {heldForSignOff
                          ? "Over $25,000: held for the Controller's sign-off."
                          : books.currency === "USD"
                            ? "Over $25,000 waits for the Controller's sign-off."
                            : `Over $25,000 (${wholeMoney(signOffIn(entity), books.currency)}) waits for the Controller's sign-off.`}
                      </FieldDescription>
                    )}
                  </Field>
                )}
              />
            </FormSection>

            <FormSection title="Books">
              <div className="grid gap-4 sm:grid-cols-2">
                <Controller
                  name="entity"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={id("entity")}>Entity</FieldLabel>
                      <Select
                        name={field.name}
                        value={field.value}
                        items={ENTITY_ITEMS}
                        onValueChange={(next) => {
                          if (!isEntity(next)) return
                          field.onChange(next)
                          // An entity brings its own cost centers.
                          form.setValue(
                            "cluster",
                            ENTITY_BOOKS[next].clusters[0] ?? "",
                            { shouldDirty: true }
                          )
                        }}
                      >
                        <SelectTrigger
                          ref={field.ref}
                          id={id("entity")}
                          className="w-full"
                          aria-invalid={fieldState.invalid}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent alignItemWithTrigger={false}>
                          <SelectGroup>
                            {ENTITIES.map((option) => (
                              <SelectItem key={option} value={option}>
                                {ENV_LABEL[option]}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                      <FieldDescription>
                        Books in {books.currency}.
                      </FieldDescription>
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />
                <Controller
                  name="cluster"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={id("cluster")}>
                        Cost center
                      </FieldLabel>
                      <Select
                        name={field.name}
                        value={field.value || null}
                        items={books.clusters.map((cluster) => ({
                          value: cluster,
                          label: cluster,
                        }))}
                        disabled={books.clusters.length === 0}
                        onValueChange={(next) => {
                          const cluster = books.clusters.find(
                            (item) => item === next
                          )
                          if (cluster) field.onChange(cluster)
                        }}
                      >
                        <SelectTrigger
                          ref={field.ref}
                          id={id("cluster")}
                          className="w-full"
                          aria-invalid={fieldState.invalid}
                        >
                          <SelectValue placeholder="None" />
                        </SelectTrigger>
                        <SelectContent alignItemWithTrigger={false}>
                          <SelectGroup>
                            {books.clusters.map((cluster) => (
                              <SelectItem key={cluster} value={cluster}>
                                {cluster}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                      {books.clusters.length === 0 ? (
                        <FieldDescription>
                          {ENV_LABEL[entity]} has none yet.
                        </FieldDescription>
                      ) : null}
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />
              </div>
            </FormSection>

            <FormSection title="Memo">
              <Controller
                name="memo"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={id("memo")}>What it is for</FieldLabel>
                    <Textarea
                      {...field}
                      id={id("memo")}
                      rows={3}
                      placeholder="Accrue November's design contractor ahead of the invoice."
                      aria-invalid={fieldState.invalid}
                    />
                    {fieldState.invalid ? (
                      <FieldError errors={[fieldState.error]} />
                    ) : (
                      <FieldDescription>
                        The entry&apos;s summary in the log.
                      </FieldDescription>
                    )}
                  </Field>
                )}
              />
            </FormSection>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t px-5 py-3">
          <Button type="submit">
            {UI_ICONS.check}
            {event ? "Save changes" : "Post entry"}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </>
  )
}
