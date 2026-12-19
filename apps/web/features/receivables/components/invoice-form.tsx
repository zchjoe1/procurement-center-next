import { useEffect, useMemo, useRef } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { cn } from "cn"
import { Controller, useForm, useWatch } from "react-hook-form"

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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SheetClose, SheetDescription, SheetTitle } from "@/components/ui/sheet"

import {
  CURRENCIES,
  CURRENCY_CODES,
  CUSTOMER_IDS,
  CUSTOMERS,
  NEW_INVOICE_OWNER,
  OWNER_IDS,
  OWNERS,
  TERMS,
  TODAY,
  type Invoice,
} from "./data"
import { DayField, MoneyField } from "./form-controls"
import {
  invoiceSchema,
  type InvoiceInput,
  type InvoiceValues,
} from "./form-schemas"
import { UI_ICONS } from "./icons"
import { contactOf, labelOf } from "./invoice-math"
import {
  CurrencyFace,
  CustomerFace,
  FIELD_LABEL_LINE,
  OwnerFace,
} from "./value-faces"

export type { InvoiceValues }

const PREFIX = "dga28-invoice"
const FORM_ID = "data-grid-advanced-28-invoice-form"
const id = (key: string) => `${PREFIX}-${key}`

const CUSTOMER_ITEMS = CUSTOMER_IDS.map((value) => ({
  value,
  label: CUSTOMERS[value].name,
}))
const CURRENCY_ITEMS = CURRENCY_CODES.map((value) => ({ value, label: value }))
const TERM_ITEMS = TERMS.map((value) => ({
  value: String(value),
  label: `Net ${value}`,
}))
const OWNER_ITEMS = OWNER_IDS.map((value) => ({
  value,
  label: OWNERS[value].name,
}))

/** A new invoice starts blank: no customer yet, sent on today's terms. */
const BLANK: InvoiceInput = {
  customerId: null,
  description: "",
  amount: null,
  currency: "USD",
  terms: 30,
  issued: TODAY,
  ownerId: NEW_INVOICE_OWNER,
}

const valuesOf = (invoice: Invoice | null): InvoiceInput =>
  invoice
    ? {
        customerId: invoice.customerId,
        description: invoice.description,
        amount: invoice.amount,
        currency: invoice.currency,
        terms: invoice.terms,
        issued: invoice.issued,
        ownerId: invoice.ownerId,
      }
    : BLANK

export function InvoiceForm({
  invoice,
  onBack,
  onSave,
}: {
  /** The invoice to edit, or null for a new one, which saves as a draft or
   *  sends at once. */
  invoice: Invoice | null
  /** Present when a view opened the form: returns to it. */
  onBack?: () => void
  onSave: (values: InvoiceValues, send: boolean) => void
}) {
  // React Hook Form with the schema's resolver, shadcn's form pattern: errors
  // stay hidden until a save is refused, then follow every change, and focus
  // moves to the first refused field.
  const schema = useMemo(() => invoiceSchema(invoice), [invoice])
  const form = useForm<InvoiceInput, unknown, InvoiceValues>({
    resolver: zodResolver(schema),
    defaultValues: valuesOf(invoice),
  })
  const currency = useWatch({ control: form.control, name: "currency" })
  const bodyRef = useRef<HTMLDivElement>(null)
  const draft = !invoice || invoice.state === "draft"
  // Once money has come in, what was billed and in which currency hold.
  const locked = !!invoice && invoice.payments.length > 0

  // Opened from a view inside an open sheet, initialFocus never runs again.
  useEffect(() => {
    bodyRef.current
      ?.querySelector<HTMLElement>(
        invoice ? `#${id("description")}` : `#${id("customer")}`
      )
      ?.focus({ preventScroll: true })
  }, [invoice])

  // Save Draft and Send Invoice both submit; the pressed one says which.
  const submit = form.handleSubmit((values, event) => {
    const submitter = (event?.nativeEvent as SubmitEvent | undefined)?.submitter
    onSave(values, submitter?.getAttribute("data-intent") === "send")
  })

  return (
    <>
      <div className="flex shrink-0 flex-col gap-1 border-b px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <SheetTitle className="min-w-0">
            {invoice ? `Edit ${labelOf(invoice)}` : "New Invoice"}
          </SheetTitle>
          <SheetClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Close"
                className="-me-1.5 -mt-1 text-muted-foreground hover:bg-transparent hover:text-foreground dark:hover:bg-transparent"
              />
            }
          >
            {UI_ICONS.close}
          </SheetClose>
        </div>
        <SheetDescription>
          {invoice && !draft
            ? "Sent already: the customer gets the updated copy."
            : "Save it as a draft, or send it to the billing contact now."}
        </SheetDescription>
      </div>

      <form
        id={FORM_ID}
        noValidate
        onSubmit={submit}
        className={cn("flex min-h-0 flex-1 flex-col", FIELD_LABEL_LINE)}
      >
        <div ref={bodyRef} className={SHEET_BODY}>
          <FieldGroup className="p-4">
            <Controller
              name="customerId"
              control={form.control}
              render={({ field, fieldState }) => {
                // The invoice keeps its contact; another customer starts at
                // their main one.
                const recipient =
                  invoice && field.value === invoice.customerId
                    ? contactOf(invoice)
                    : field.value
                      ? CUSTOMERS[field.value].contact
                      : null
                return (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={id("customer")}>Customer</FieldLabel>
                    <Select
                      value={field.value}
                      items={CUSTOMER_ITEMS}
                      disabled={!draft}
                      onValueChange={(value) => {
                        const customerId = CUSTOMER_IDS.find(
                          (item) => item === value
                        )
                        if (!customerId) return
                        const customer = CUSTOMERS[customerId]
                        field.onChange(customerId)
                        // A customer brings their currency and their owner.
                        form.setValue("currency", customer.currency, {
                          shouldDirty: true,
                        })
                        form.setValue("ownerId", customer.ownerId, {
                          shouldDirty: true,
                        })
                      }}
                    >
                      <SelectTrigger
                        ref={field.ref}
                        id={id("customer")}
                        className="w-full"
                        aria-invalid={fieldState.invalid}
                      >
                        <SelectValue placeholder="Pick a customer">
                          {field.value ? (
                            <CustomerFace customerId={field.value} />
                          ) : null}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent alignItemWithTrigger={false}>
                        <SelectGroup>
                          {CUSTOMER_IDS.map((customerId) => (
                            <SelectItem key={customerId} value={customerId}>
                              <CustomerFace customerId={customerId} plain />
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    {fieldState.invalid ? (
                      <FieldError errors={[fieldState.error]} />
                    ) : recipient ? (
                      <FieldDescription>
                        Goes to {recipient.name}, {recipient.email}
                      </FieldDescription>
                    ) : null}
                  </Field>
                )
              }}
            />

            <Controller
              name="description"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={id("description")}>
                    Description
                  </FieldLabel>
                  <Input
                    {...field}
                    id={id("description")}
                    placeholder="Growth Plan, 5 seats"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                name="amount"
                control={form.control}
                render={({ field, fieldState }) => (
                  <MoneyField
                    id={id("amount")}
                    label="Amount"
                    currency={currency}
                    {...field}
                    fieldState={fieldState}
                  />
                )}
              />
              <Controller
                name="currency"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={id("currency")}>Currency</FieldLabel>
                    <Select
                      value={field.value}
                      items={CURRENCY_ITEMS}
                      disabled={locked}
                      onValueChange={(value) => {
                        const next = CURRENCY_CODES.find(
                          (item) => item === value
                        )
                        if (next) field.onChange(next)
                      }}
                    >
                      <SelectTrigger
                        ref={field.ref}
                        id={id("currency")}
                        className="w-full"
                        aria-invalid={fieldState.invalid}
                      >
                        <SelectValue>
                          <CurrencyFace code={field.value} named />
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent alignItemWithTrigger={false}>
                        <SelectGroup>
                          {CURRENCY_CODES.map((code) => (
                            <SelectItem key={code} value={code}>
                              <CurrencyFace code={code} named />
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    {fieldState.invalid ? (
                      <FieldError errors={[fieldState.error]} />
                    ) : (
                      <FieldDescription>
                        {locked
                          ? "Locked once a payment is in."
                          : field.value === "USD"
                            ? "Totals are kept in USD."
                            : `Counts as $${CURRENCIES[field.value].usdRate} per ${CURRENCIES[field.value].symbol}1 in totals.`}
                      </FieldDescription>
                    )}
                  </Field>
                )}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                name="terms"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={id("terms")}>Terms</FieldLabel>
                    <Select
                      value={String(field.value)}
                      items={TERM_ITEMS}
                      onValueChange={(value) => {
                        const terms = TERMS.find(
                          (item) => String(item) === value
                        )
                        if (terms !== undefined) field.onChange(terms)
                      }}
                    >
                      <SelectTrigger
                        ref={field.ref}
                        id={id("terms")}
                        className="w-full"
                        aria-invalid={fieldState.invalid}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent alignItemWithTrigger={false}>
                        <SelectGroup>
                          {TERM_ITEMS.map((item) => (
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
                name="issued"
                control={form.control}
                render={({ field, fieldState }) => (
                  <DayField
                    id={id("issued")}
                    label={draft ? "Send on" : "Issued"}
                    min={draft ? TODAY : undefined}
                    max={draft ? undefined : TODAY}
                    hint={draft ? "Send Invoice sends it today." : undefined}
                    {...field}
                    fieldState={fieldState}
                  />
                )}
              />
            </div>

            <Controller
              name="ownerId"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={id("owner")}>Owner</FieldLabel>
                  <Select
                    value={field.value}
                    items={OWNER_ITEMS}
                    onValueChange={(value) => {
                      const ownerId = OWNER_IDS.find((item) => item === value)
                      if (ownerId) field.onChange(ownerId)
                    }}
                  >
                    <SelectTrigger
                      ref={field.ref}
                      id={id("owner")}
                      className="w-full"
                      aria-invalid={fieldState.invalid}
                    >
                      <SelectValue>
                        <OwnerFace ownerId={field.value} />
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent alignItemWithTrigger={false}>
                      <SelectGroup>
                        {OWNER_IDS.map((ownerId) => (
                          <SelectItem key={ownerId} value={ownerId}>
                            <OwnerFace ownerId={ownerId} plain />
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  {fieldState.invalid ? (
                    <FieldError errors={[fieldState.error]} />
                  ) : (
                    <FieldDescription>
                      Chases it if it runs late.
                    </FieldDescription>
                  )}
                </Field>
              )}
            />
          </FieldGroup>
        </div>

        {/* The footer is a muted band: its secondary buttons are outlined. */}
        <div className={SHEET_FOOTER}>
          {onBack ? (
            <Button
              type="button"
              variant="outline"
              className="me-auto"
              onClick={onBack}
            >
              Back
            </Button>
          ) : (
            <SheetClose
              render={
                <Button type="button" variant="outline" className="me-auto" />
              }
            >
              Cancel
            </SheetClose>
          )}
          {draft ? (
            <>
              <Button type="submit" variant="outline" data-intent="draft">
                Save Draft
              </Button>
              <Button type="submit" data-intent="send">
                {UI_ICONS.send}
                Send Invoice
              </Button>
            </>
          ) : (
            <Button type="submit" data-intent="save">
              Save Changes
            </Button>
          )}
        </div>
      </form>
    </>
  )
}

/** Pinned under the scrolling body, 16px on every side like the header. */
export const SHEET_FOOTER =
  "bg-muted flex shrink-0 flex-wrap items-center gap-2 border-t p-4"

/** Only the body scrolls; header band, tabs and footer stay put. */
export const SHEET_BODY =
  "scroll-fade-y no-scrollbar min-h-0 flex-1 scroll-py-10 overflow-y-auto"
