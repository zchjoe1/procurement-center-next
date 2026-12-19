import { useEffect, useRef } from "react"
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
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SheetClose, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"

import { MONTH_NAMES, REPORT_YEAR, isOwner, isSectionId } from "./data"
import { formatMoney } from "./format"
import { amountOf, lineSchema, type LineFormValues } from "./form-schemas"
import { ownerOfSection, type LineValues } from "./inputs"
import type { LineFigures } from "./model"
import {
  CAP_TRUNCATE,
  OwnerAvatar,
  OwnerFace,
  SectionFace,
} from "./value-faces"
import { HEADER_BAND, ID, SHEET_BODY, SHEET_FOOTER } from "./line-sheet-shared"
import {
  CloseButton,
  ConfidenceSelect,
  FactGroup,
  FramedSection,
} from "./line-sheet-parts"
import {
  FORECAST_FIELDS,
  NEW_DRAFT,
  OWNER_OPTIONS,
  SECTION_OPTIONS,
  draftOf,
} from "./line-sheet-form-data"

// ── Form: a new line or a saved one ──

export function LineForm({
  item,
  onSave,
}: {
  /** The saved line on an edit; null on New Line. */
  item: LineFigures | null
  onSave: (values: LineValues) => void
}) {
  const line = item?.line ?? null
  // shadcn's form pattern: React Hook Form on the schema's resolver. Errors
  // stay hidden until a save is refused, then follow every change; the first
  // refused field takes the focus.
  const form = useForm<LineFormValues>({
    resolver: zodResolver(lineSchema),
    defaultValues: line ? draftOf(line) : NEW_DRAFT,
  })
  const section = useWatch({ control: form.control, name: "section" })
  // A new line's owner follows its section until one is picked by hand.
  const ownerPicked = useRef(line !== null)
  const bodyRef = useRef<HTMLDivElement>(null)

  // Edit opens from the view inside an open sheet, where initialFocus never
  // runs again; the form takes focus itself so it is not dropped on the page.
  // New Line opens with the sheet, and both land on the name.
  useEffect(() => {
    bodyRef.current
      ?.querySelector<HTMLElement>(`#${ID}-name`)
      ?.focus({ preventScroll: true })
  }, [])

  const submit = form.handleSubmit((values) =>
    onSave({
      label: values.label,
      section: values.section,
      ownerId: values.ownerId,
      contra: values.section === "revenue" && values.contra,
      forecast: [
        amountOf(values.m9),
        amountOf(values.m10),
        amountOf(values.m11),
      ],
      confidence: values.confidence,
    })
  )

  return (
    <>
      <div className={HEADER_BAND}>
        <div className="flex h-7 items-center justify-between gap-2">
          <SheetTitle className={cn("min-w-0", CAP_TRUNCATE)}>
            {line ? "Edit Line" : "New Line"}
          </SheetTitle>
          <CloseButton />
        </div>
        <SheetDescription>
          {line ? line.label : `Joins the FY ${REPORT_YEAR} outlook mid year`}
        </SheetDescription>
      </div>

      <form
        id={`${ID}-form`}
        noValidate
        onSubmit={submit}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div ref={bodyRef} className={SHEET_BODY}>
          <div className="flex flex-col gap-4 p-4">
            <FramedSection title="Line" hint="Where it sits and who owns it.">
              <FieldGroup className="gap-5">
                <Controller
                  name="label"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={`${ID}-name`}>Name</FieldLabel>
                      <Input
                        {...field}
                        id={`${ID}-name`}
                        placeholder="Enterprise Plan"
                        autoComplete="off"
                        aria-invalid={fieldState.invalid}
                      />
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />
                <div className="grid grid-cols-2 gap-4">
                  <Controller
                    name="section"
                    control={form.control}
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor={`${ID}-section`}>
                          Section
                        </FieldLabel>
                        <Select
                          name={field.name}
                          value={field.value}
                          items={SECTION_OPTIONS}
                          onValueChange={(next) => {
                            if (next === null || !isSectionId(next)) return
                            field.onChange(next)
                            if (!ownerPicked.current)
                              form.setValue("ownerId", ownerOfSection(next))
                          }}
                        >
                          <SelectTrigger
                            ref={field.ref}
                            id={`${ID}-section`}
                            aria-invalid={fieldState.invalid}
                            className="w-full"
                          >
                            <SelectValue>
                              {(value: string) =>
                                isSectionId(value) ? (
                                  <SectionFace
                                    section={value}
                                    surface="var(--background)"
                                  />
                                ) : null
                              }
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent
                            align="start"
                            alignItemWithTrigger={false}
                          >
                            <SelectGroup>
                              <SelectLabel>Sections</SelectLabel>
                              {SECTION_OPTIONS.map((option) => (
                                <SelectItem
                                  key={option.value}
                                  value={option.value}
                                >
                                  <SectionFace
                                    section={option.value}
                                    surface="var(--popover)"
                                  />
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
                    name="ownerId"
                    control={form.control}
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor={`${ID}-owner`}>Owner</FieldLabel>
                        <Select
                          name={field.name}
                          value={field.value}
                          items={OWNER_OPTIONS}
                          onValueChange={(next) => {
                            if (next === null || !isOwner(next)) return
                            ownerPicked.current = true
                            field.onChange(next)
                          }}
                        >
                          <SelectTrigger
                            ref={field.ref}
                            id={`${ID}-owner`}
                            aria-invalid={fieldState.invalid}
                            className="w-full"
                          >
                            <SelectValue>
                              {(value: string) => <OwnerFace ownerId={value} />}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent
                            align="start"
                            alignItemWithTrigger={false}
                          >
                            <SelectGroup>
                              <SelectLabel>Owners</SelectLabel>
                              {OWNER_OPTIONS.map((option) => (
                                <SelectItem
                                  key={option.value}
                                  value={option.value}
                                >
                                  <OwnerAvatar ownerId={option.value} />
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
                </div>
                {section === "revenue" && (
                  <Controller
                    name="contra"
                    control={form.control}
                    render={({ field, fieldState }) => (
                      <Field
                        orientation="horizontal"
                        data-invalid={fieldState.invalid}
                      >
                        <Switch
                          ref={field.ref}
                          id={`${ID}-contra`}
                          name={field.name}
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          aria-invalid={fieldState.invalid}
                        />
                        <FieldLabel
                          htmlFor={`${ID}-contra`}
                          className="font-normal"
                        >
                          Comes off revenue, like credits or refunds
                        </FieldLabel>
                      </Field>
                    )}
                  />
                )}
              </FieldGroup>
            </FramedSection>

            <FramedSection
              title="Plan"
              hint={
                item
                  ? "The approved budget stays as set."
                  : "The budget was approved without this line."
              }
            >
              <FactGroup
                facts={[
                  ["Budget", formatMoney(item?.budgetFy ?? 0)],
                  ["Closed", `${formatMoney(item?.closed ?? 0)}, Jan to Sep`],
                ]}
              />
            </FramedSection>

            <FramedSection
              title="Forecast"
              hint="The open months, in $ thousands."
            >
              <FieldGroup className="gap-5">
                <div className="grid grid-cols-3 gap-3">
                  {FORECAST_FIELDS.map((key, index) => (
                    <Controller
                      key={key}
                      name={key}
                      control={form.control}
                      render={({ field, fieldState }) => (
                        <Field data-invalid={fieldState.invalid}>
                          <FieldLabel htmlFor={`${ID}-${key}`}>
                            {MONTH_NAMES[9 + index]}
                          </FieldLabel>
                          <InputGroup>
                            <InputGroupAddon>$</InputGroupAddon>
                            <InputGroupInput
                              {...field}
                              id={`${ID}-${key}`}
                              inputMode="decimal"
                              autoComplete="off"
                              aria-invalid={fieldState.invalid}
                              className="tabular-nums"
                            />
                            <InputGroupAddon align="inline-end">
                              K
                            </InputGroupAddon>
                          </InputGroup>
                          {fieldState.invalid && (
                            <FieldError errors={[fieldState.error]} />
                          )}
                        </Field>
                      )}
                    />
                  ))}
                </div>
                <Controller
                  name="confidence"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={`${ID}-confidence`}>
                        Confidence
                      </FieldLabel>
                      <ConfidenceSelect
                        id={`${ID}-confidence`}
                        value={field.value}
                        onChange={field.onChange}
                        invalid={fieldState.invalid}
                        triggerRef={field.ref}
                      />
                      {fieldState.invalid ? (
                        <FieldError errors={[fieldState.error]} />
                      ) : (
                        <FieldDescription>
                          How sure the owner is of these months.
                        </FieldDescription>
                      )}
                    </Field>
                  )}
                />
              </FieldGroup>
            </FramedSection>
          </div>
        </div>

        <div className={SHEET_FOOTER}>
          <SheetClose
            render={
              <Button type="button" variant="outline" className="ms-auto" />
            }
          >
            Cancel
          </SheetClose>
          <Button type="submit">{line ? "Save Line" : "Add Line"}</Button>
        </div>
      </form>
    </>
  )
}
