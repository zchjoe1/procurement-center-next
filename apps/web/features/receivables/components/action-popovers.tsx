import {
  useMemo,
  useState,
  type FormEvent,
  type ReactElement,
  type ReactNode,
} from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { cn } from "cn"
import { Controller, useForm, useWatch } from "react-hook-form"

import { Button } from "@/components/ui/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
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
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import {
  METHOD_LABELS,
  PAYMENT_METHODS,
  TODAY,
  type Invoice,
  type PaymentMethod,
} from "./data"
import { DayField, MoneyField } from "./form-controls"
import {
  callSchema,
  disputeSchema,
  paymentSchema,
  type CallValues,
  type DisputeValues,
  type PaymentInput,
} from "./form-schemas"
import { addDays, formatMoney } from "./format"
import { UI_ICONS } from "./icons"
import { type CallOutcome } from "./invoice-actions"
import { balanceOf, contactOf, labelOf } from "./invoice-math"
import { FIELD_LABEL_LINE, MethodFace } from "./value-faces"

const METHOD_ITEMS = PAYMENT_METHODS.map((method) => ({
  value: method,
  label: METHOD_LABELS[method],
}))

/** Header, fields and a pinned pair of buttons, in one small popover. */
function PopoverForm({
  open,
  onOpenChange,
  trigger,
  triggerLabel,
  title,
  description,
  submitLabel,
  onSubmit,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger: ReactElement
  /** What the trigger button says. */
  triggerLabel: ReactNode
  title: string
  description: string
  submitLabel: string
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  children: ReactNode
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger render={trigger}>{triggerLabel}</PopoverTrigger>
      <PopoverContent side="top" align="end" className="w-80">
        <form
          noValidate
          onSubmit={onSubmit}
          className={cn("flex flex-col gap-4", FIELD_LABEL_LINE)}
        >
          <PopoverHeader>
            <PopoverTitle>{title}</PopoverTitle>
            <PopoverDescription>{description}</PopoverDescription>
          </PopoverHeader>
          <FieldGroup className="gap-4">{children}</FieldGroup>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit">{submitLabel}</Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}

// ── Record payment ──

export interface PaymentDraft {
  amount: number
  day: string
  method: PaymentMethod
}

export function RecordPaymentPopover({
  invoice,
  trigger,
  onRecord,
}: {
  invoice: Invoice
  trigger: ReactElement
  onRecord: (payment: PaymentDraft) => void
}) {
  const balance = balanceOf(invoice)
  const [open, setOpen] = useState(false)
  const schema = useMemo(() => paymentSchema(invoice), [invoice])
  // The schema's output is the draft: an amount it has refused empty is never
  // saved as one.
  const form = useForm<PaymentInput, unknown, PaymentDraft>({
    resolver: zodResolver(schema),
    defaultValues: { amount: balance, day: TODAY, method: "bank" },
  })

  return (
    <PopoverForm
      open={open}
      onOpenChange={(next) => {
        // Each open starts from the full balance, today, by bank.
        if (next) form.reset({ amount: balance, day: TODAY, method: "bank" })
        setOpen(next)
      }}
      trigger={trigger}
      triggerLabel={
        <>
          {UI_ICONS.payment}
          Record Payment
        </>
      }
      title="Record Payment"
      description={`${labelOf(invoice)} owes ${formatMoney(balance, invoice.currency)}.`}
      submitLabel="Record"
      onSubmit={form.handleSubmit((payment) => {
        onRecord(payment)
        setOpen(false)
      })}
    >
      <Controller
        name="amount"
        control={form.control}
        render={({ field, fieldState }) => (
          <MoneyField
            id="dga28-payment-amount"
            label="Amount received"
            currency={invoice.currency}
            max={balance}
            {...field}
            fieldState={fieldState}
          />
        )}
      />
      <Controller
        name="day"
        control={form.control}
        render={({ field, fieldState }) => (
          <DayField
            id="dga28-payment-day"
            label="Received on"
            min={invoice.issued}
            max={TODAY}
            {...field}
            fieldState={fieldState}
          />
        )}
      />
      <Controller
        name="method"
        control={form.control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="dga28-payment-method">Method</FieldLabel>
            <Select
              value={field.value}
              items={METHOD_ITEMS}
              onValueChange={(value) => {
                const next = PAYMENT_METHODS.find((item) => item === value)
                if (next) field.onChange(next)
              }}
            >
              <SelectTrigger
                ref={field.ref}
                id="dga28-payment-method"
                className="w-full"
                aria-invalid={fieldState.invalid}
              >
                <SelectValue>
                  <MethodFace method={field.value} />
                </SelectValue>
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectGroup>
                  {PAYMENT_METHODS.map((item) => (
                    <SelectItem key={item} value={item}>
                      <MethodFace method={item} />
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />
    </PopoverForm>
  )
}

// ── Log call ──

const OUTCOMES: { value: CallOutcome; label: string }[] = [
  { value: "promised", label: "Promised" },
  { value: "noAnswer", label: "No Answer" },
  { value: "disputed", label: "Disputed" },
]

const callDefaults = (): CallValues => ({
  outcome: "promised",
  day: addDays(TODAY, 3),
  note: "",
})

export function LogCallPopover({
  invoice,
  trigger,
  onLog,
}: {
  invoice: Invoice
  trigger: ReactElement
  onLog: (
    outcome: CallOutcome,
    details: { day?: string; note?: string }
  ) => void
}) {
  const contact = contactOf(invoice)
  const [open, setOpen] = useState(false)
  const form = useForm<CallValues>({
    resolver: zodResolver(callSchema),
    defaultValues: callDefaults(),
  })
  const outcome = useWatch({ control: form.control, name: "outcome" })

  return (
    <PopoverForm
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(callDefaults())
        setOpen(next)
      }}
      trigger={trigger}
      triggerLabel={
        <>
          {UI_ICONS.call}
          Log Call
        </>
      }
      title="Log Call"
      description={`${contact.name}, ${contact.phone}`}
      submitLabel="Log Call"
      onSubmit={form.handleSubmit((values) => {
        onLog(values.outcome, {
          day: values.outcome === "promised" ? values.day : undefined,
          note: values.note,
        })
        setOpen(false)
      })}
    >
      <Controller
        name="outcome"
        control={form.control}
        // What the day and the note must hold turns on the outcome.
        rules={{ deps: ["day", "note"] }}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel id="dga28-call-outcome">Outcome</FieldLabel>
            {/* One joined control: a mode switch, never loose buttons. */}
            <ToggleGroup
              multiple={false}
              spacing={0}
              variant="outline"
              aria-labelledby="dga28-call-outcome"
              aria-invalid={fieldState.invalid}
              value={[field.value]}
              onValueChange={(value: string[]) => {
                const next = OUTCOMES.find((item) => item.value === value[0])
                if (next) field.onChange(next.value)
              }}
              className="w-full"
            >
              {OUTCOMES.map((item) => (
                <ToggleGroupItem
                  key={item.value}
                  value={item.value}
                  className="flex-1"
                >
                  {item.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />
      {outcome === "promised" ? (
        <Controller
          name="day"
          control={form.control}
          render={({ field, fieldState }) => (
            <DayField
              id="dga28-call-day"
              label="Pays by"
              min={addDays(TODAY, 1)}
              hint="Reminders hold until the day after."
              {...field}
              fieldState={fieldState}
            />
          )}
        />
      ) : null}
      <Controller
        name="note"
        control={form.control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="dga28-call-note">
              {outcome === "disputed" ? "What they question" : "Note"}
            </FieldLabel>
            <Textarea
              {...field}
              id="dga28-call-note"
              rows={2}
              placeholder={
                outcome === "disputed"
                  ? "Seats on the annual plan"
                  : outcome === "promised"
                    ? "Paying from the next payment run"
                    : "Left a voicemail"
              }
              aria-invalid={fieldState.invalid}
            />
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />
    </PopoverForm>
  )
}

// ── Settle dispute ──

const DISPUTE_DEFAULTS: DisputeValues = {
  settlement: "stands",
  credit: null,
  note: "",
}

export function ResolveDisputePopover({
  invoice,
  trigger,
  onResolve,
}: {
  invoice: Invoice
  trigger: ReactElement
  onResolve: (credit: number, note: string) => void
}) {
  const balance = balanceOf(invoice)
  const [open, setOpen] = useState(false)
  const schema = useMemo(() => disputeSchema(invoice), [invoice])
  const form = useForm<DisputeValues>({
    resolver: zodResolver(schema),
    defaultValues: DISPUTE_DEFAULTS,
  })
  const settlement = useWatch({ control: form.control, name: "settlement" })

  return (
    <PopoverForm
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(DISPUTE_DEFAULTS)
        setOpen(next)
      }}
      trigger={trigger}
      triggerLabel={
        <>
          {UI_ICONS.dispute}
          Settle Dispute
        </>
      }
      title="Settle Dispute"
      description={
        invoice.dispute?.note ?? "The customer questions this invoice."
      }
      submitLabel="Settle"
      onSubmit={form.handleSubmit((values) => {
        onResolve(
          values.settlement === "credit" ? (values.credit ?? 0) : 0,
          values.note
        )
        setOpen(false)
      })}
    >
      <Controller
        name="settlement"
        control={form.control}
        // A credit is asked for only when part of the amount is conceded.
        rules={{ deps: ["credit"] }}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel id="dga28-dispute-outcome">Outcome</FieldLabel>
            <ToggleGroup
              multiple={false}
              spacing={0}
              variant="outline"
              aria-labelledby="dga28-dispute-outcome"
              aria-invalid={fieldState.invalid}
              value={[field.value]}
              onValueChange={(value: string[]) => {
                if (value[0] === "stands" || value[0] === "credit")
                  field.onChange(value[0])
              }}
              className="w-full"
            >
              <ToggleGroupItem value="stands" className="flex-1">
                Amount Stands
              </ToggleGroupItem>
              <ToggleGroupItem value="credit" className="flex-1">
                Credit Part
              </ToggleGroupItem>
            </ToggleGroup>
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />
      {settlement === "credit" ? (
        <Controller
          name="credit"
          control={form.control}
          render={({ field, fieldState }) => (
            <MoneyField
              id="dga28-dispute-credit"
              label="Credit note"
              currency={invoice.currency}
              max={balance}
              hint="Comes off the total; reminders resume on the rest."
              {...field}
              fieldState={fieldState}
            />
          )}
        />
      ) : null}
      <Controller
        name="note"
        control={form.control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="dga28-dispute-note">Note</FieldLabel>
            <Textarea
              {...field}
              id="dga28-dispute-note"
              rows={2}
              placeholder="Agreed the 2 seats on the call"
              aria-invalid={fieldState.invalid}
            />
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />
    </PopoverForm>
  )
}
