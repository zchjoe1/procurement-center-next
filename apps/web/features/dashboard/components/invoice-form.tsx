import { useEffect, useRef, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { format, parseISO } from "date-fns"
import { Controller, useForm, useWatch } from "react-hook-form"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Field,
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
import {
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

import {
  CHANNELS,
  ORDER_STATUSES,
  PLANS,
  STAGES_BY_STATUS,
  type OrderStatus,
} from "./data"
import { MAX_REPORT_DATE } from "./report-range"
import {
  draftQuantity,
  invoiceSchema,
  planOf,
  withStage,
  withStatus,
  type InvoiceDraft,
} from "./invoice-draft"
import { FactList, SheetSection } from "./sheet-section"
import { formatCurrency } from "./value-faces"
import { CalendarIcon } from "lucide-react"

/** The sheet opens on this field; a refused save focuses the first bad one. */
export const FIRST_FIELD_ID = "invoice-customer"

/** Two fields side by side in the 24rem sheet; stacked in a phone's
 *  narrower one, where a date or a stage would truncate. */
const FIELD_PAIR = "grid gap-3 @2xs/field-group:grid-cols-2"

const fieldId = (field: string) => `invoice-${field}`
const errorId = (field: "customer" | "quantity" | "progress") =>
  `${fieldId(field)}-error`

const PLAN_ITEMS = PLANS.map((plan) => ({
  value: plan.sku,
  label: plan.product,
}))

/** Body and footer of the invoice sheet in New and Edit. React Hook Form
 *  with the schema's resolver, shadcn's form pattern: errors stay hidden
 *  until a save is refused, then follow each change, and the refused save
 *  focuses the first bad field. */
export function InvoiceForm({
  title,
  description,
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  title: string
  description: string
  initial: InvoiceDraft
  submitLabel: string
  onSubmit: (draft: InvoiceDraft) => void
  onCancel: () => void
}) {
  const [dateOpen, setDateOpen] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  const form = useForm<InvoiceDraft>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: initial,
  })
  const [sku, quantityText, status] = useWatch({
    control: form.control,
    name: ["sku", "quantity", "status"],
  })
  // Quantity's error spans the pair it sits in, so it renders below the pair.
  const quantityError = form.formState.errors.quantity
  const plan = planOf(sku)
  const quantity = draftQuantity({ quantity: quantityText })

  // Edit swaps in for the view's footer, so focus would drop to the page.
  useEffect(() => {
    formRef.current
      ?.querySelector<HTMLElement>(`#${FIRST_FIELD_ID}`)
      ?.focus({ preventScroll: true })
  }, [])

  /** A field another one sets: the stage a status brings, the percent a
   *  stage brings. Once a save is refused it is checked again with it. */
  function setLinked(name: "stage" | "progress", value: string) {
    form.setValue(name, value, {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    })
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle className="tabular-nums">{title}</SheetTitle>
        <SheetDescription>{description}</SheetDescription>
      </SheetHeader>
      <form
        ref={formRef}
        id={fieldId("form")}
        noValidate
        onSubmit={form.handleSubmit((values) => onSubmit(values))}
        aria-label={title}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4">
          <SheetSection title="Customer">
            <FieldGroup className="gap-3">
              <Controller
                name="customer"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={FIRST_FIELD_ID}>Name</FieldLabel>
                    <Input
                      {...field}
                      id={FIRST_FIELD_ID}
                      autoComplete="off"
                      placeholder="Customer or company"
                      aria-invalid={fieldState.invalid}
                      aria-describedby={
                        fieldState.invalid ? errorId("customer") : undefined
                      }
                    />
                    {fieldState.invalid && (
                      <FieldError
                        id={errorId("customer")}
                        errors={[fieldState.error]}
                      />
                    )}
                  </Field>
                )}
              />
              <Controller
                name="channel"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={fieldId("channel")}>
                      Channel
                    </FieldLabel>
                    <Select
                      name={field.name}
                      value={field.value}
                      onValueChange={(channel) => {
                        if (channel) field.onChange(channel)
                      }}
                    >
                      <SelectTrigger
                        ref={field.ref}
                        id={fieldId("channel")}
                        className="w-full"
                        aria-invalid={fieldState.invalid}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {CHANNELS.map((channel) => (
                            <SelectItem key={channel} value={channel}>
                              {channel}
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
          </SheetSection>

          <SheetSection title="Line Item">
            <FieldGroup className="gap-3">
              <Controller
                name="sku"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={fieldId("plan")}>Plan</FieldLabel>
                    <Select
                      name={field.name}
                      value={field.value}
                      items={PLAN_ITEMS}
                      onValueChange={(next) => {
                        if (next) field.onChange(next)
                      }}
                    >
                      <SelectTrigger
                        ref={field.ref}
                        id={fieldId("plan")}
                        className="w-full"
                        aria-invalid={fieldState.invalid}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {PLANS.map((option) => (
                            <SelectItem key={option.sku} value={option.sku}>
                              {option.product}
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
              <div className={FIELD_PAIR}>
                <Controller
                  name="quantity"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={fieldId("quantity")}>
                        Quantity
                      </FieldLabel>
                      <Input
                        {...field}
                        id={fieldId("quantity")}
                        type="number"
                        inputMode="numeric"
                        step={1}
                        className="tabular-nums"
                        aria-invalid={fieldState.invalid}
                        aria-describedby={
                          fieldState.invalid ? errorId("quantity") : undefined
                        }
                      />
                    </Field>
                  )}
                />
                <Controller
                  name="date"
                  control={form.control}
                  render={({ field, fieldState }) => {
                    const issued = parseISO(field.value)
                    return (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor={fieldId("date")}>
                          Issued
                        </FieldLabel>
                        <Popover open={dateOpen} onOpenChange={setDateOpen}>
                          <PopoverTrigger
                            render={
                              <Button
                                ref={field.ref}
                                id={fieldId("date")}
                                type="button"
                                size="default"
                                variant="outline"
                                className="group/pick-date w-full justify-between font-normal tabular-nums"
                                aria-invalid={fieldState.invalid}
                              >
                                <span className="truncate">
                                  {format(issued, "MMM dd, yyyy")}
                                </span>
                                <CalendarIcon
                                  className="shrink-0 text-muted-foreground/80 transition-colors group-hover/pick-date:text-foreground"
                                  aria-hidden="true"
                                />
                              </Button>
                            }
                          />
                          <PopoverContent align="end" className="w-auto p-0">
                            <Calendar
                              mode="single"
                              required
                              selected={issued}
                              onSelect={(day) => {
                                field.onChange(format(day, "yyyy-MM-dd"))
                                setDateOpen(false)
                              }}
                              defaultMonth={issued}
                              // The demo's today, as in the header range picker.
                              today={MAX_REPORT_DATE}
                              endMonth={MAX_REPORT_DATE}
                              disabled={{ after: MAX_REPORT_DATE }}
                            />
                          </PopoverContent>
                        </Popover>
                        {fieldState.invalid && (
                          <FieldError errors={[fieldState.error]} />
                        )}
                      </Field>
                    )
                  }}
                />
              </div>
              {quantityError && (
                <FieldError id={errorId("quantity")} errors={[quantityError]} />
              )}
              <FactList
                facts={[
                  {
                    label: "Unit Price",
                    value: formatCurrency(plan.unitPrice),
                  },
                  {
                    label: "Total",
                    value: (
                      <span className="font-medium">
                        {quantity === null
                          ? "—"
                          : formatCurrency(quantity * plan.unitPrice)}
                      </span>
                    ),
                  },
                ]}
              />
            </FieldGroup>
          </SheetSection>

          <SheetSection title="Collection">
            <FieldGroup className="gap-3">
              <div className={FIELD_PAIR}>
                <Controller
                  name="status"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={fieldId("status")}>
                        Status
                      </FieldLabel>
                      <Select
                        name={field.name}
                        value={field.value}
                        onValueChange={(next: OrderStatus | null) => {
                          if (!next) return
                          // A new status brings its first stage, and that
                          // stage its percent.
                          const draft = withStatus(form.getValues(), next)
                          field.onChange(next)
                          setLinked("stage", draft.stage)
                          setLinked("progress", draft.progress)
                        }}
                      >
                        <SelectTrigger
                          ref={field.ref}
                          id={fieldId("status")}
                          className="w-full"
                          aria-invalid={fieldState.invalid}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {ORDER_STATUSES.map((option) => (
                              <SelectItem key={option} value={option}>
                                {option}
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
                  name="stage"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={fieldId("stage")}>Stage</FieldLabel>
                      <Select
                        name={field.name}
                        value={field.value}
                        onValueChange={(next) => {
                          if (!next) return
                          const draft = withStage(form.getValues(), next)
                          field.onChange(next)
                          setLinked("progress", draft.progress)
                        }}
                      >
                        <SelectTrigger
                          ref={field.ref}
                          id={fieldId("stage")}
                          className="w-full"
                          aria-invalid={fieldState.invalid}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {STAGES_BY_STATUS[status].map((stage) => (
                              <SelectItem key={stage} value={stage}>
                                {stage}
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
              </div>
              <Controller
                name="progress"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={fieldId("progress")}>
                      Collected
                    </FieldLabel>
                    <InputGroup>
                      <InputGroupInput
                        {...field}
                        id={fieldId("progress")}
                        type="number"
                        inputMode="numeric"
                        step={1}
                        className="tabular-nums"
                        aria-invalid={fieldState.invalid}
                        aria-describedby={
                          fieldState.invalid ? errorId("progress") : undefined
                        }
                      />
                      <InputGroupAddon align="inline-end">
                        <InputGroupText>%</InputGroupText>
                      </InputGroupAddon>
                    </InputGroup>
                    {fieldState.invalid && (
                      <FieldError
                        id={errorId("progress")}
                        errors={[fieldState.error]}
                      />
                    )}
                  </Field>
                )}
              />
            </FieldGroup>
          </SheetSection>
        </div>
        <SheetFooter className="flex-row justify-end border-t px-4 py-3">
          <Button
            type="button"
            variant="outline"
            size="default"
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button type="submit" size="default">
            {submitLabel}
          </Button>
        </SheetFooter>
      </form>
    </>
  )
}
