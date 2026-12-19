import { useId } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Badge } from "@/components/reui/badge"
import { Controller, useForm } from "react-hook-form"

import { Button } from "@/components/ui/button"
import {
  Field,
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
import { Textarea } from "@/components/ui/textarea"

import { MONTH_NAMES, MONTHS, REPORT_YEAR, type Note } from "./data"
import { noteSchema, type NoteFormValues } from "./form-schemas"
import { UI_ICONS } from "./icons"
import { CAP_BOX, OwnerFace } from "./value-faces"
import { noteDate } from "./line-sheet-parts"

// ── Notes ──

export function NoteList({
  notes,
  onRemove,
}: {
  notes: Note[]
  onRemove: (note: Note) => void
}) {
  if (notes.length === 0)
    return (
      <p className="px-3 py-4 text-sm text-muted-foreground">
        No notes yet. Explain a month&apos;s variance below.
      </p>
    )
  const sorted = [...notes].sort((a, b) => a.month - b.month)
  return (
    <ul className="flex flex-col divide-y">
      {sorted.map((note) => (
        <li key={note.id} className="flex flex-col gap-1.5 px-3 py-2.5">
          <div className="flex h-6 min-w-0 items-center gap-2 text-xs">
            <span className="min-w-0 text-foreground">
              <OwnerFace ownerId={note.authorId} size="sm" />
            </span>
            <Badge variant="outline" className="shrink-0">
              <span className={CAP_BOX}>{MONTHS[note.month]}</span>
            </Badge>
            <span className="ms-auto shrink-0 text-muted-foreground tabular-nums">
              {noteDate(note.date)}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={`Remove the ${MONTH_NAMES[note.month]} note`}
              className="-me-1 text-muted-foreground"
              onClick={() => onRemove(note)}
            >
              {UI_ICONS.trash}
            </Button>
          </div>
          <p className="text-sm">{note.text}</p>
        </li>
      ))}
    </ul>
  )
}

const NOTE_MONTHS = MONTHS.map((name, month) => ({
  value: String(month),
  label: `${MONTH_NAMES[month]} ${REPORT_YEAR}`,
  short: name,
}))

export function NoteForm({
  defaultMonth,
  onAdd,
}: {
  defaultMonth: number
  onAdd: (month: number, text: string) => void
}) {
  // shadcn's form pattern: React Hook Form on the schema's resolver checks on
  // submit, then on every change, and focuses the first field it refuses.
  const form = useForm<NoteFormValues>({
    resolver: zodResolver(noteSchema),
    defaultValues: { month: String(defaultMonth), text: "" },
  })
  const textId = useId()
  const monthId = useId()
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={form.handleSubmit((values) => {
        onAdd(Number(values.month), values.text)
        // The month stays picked for the next note; the text starts over.
        form.reset({ month: values.month, text: "" })
      })}
    >
      <FieldGroup className="gap-3">
        <Controller
          name="month"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={monthId}>Month</FieldLabel>
              <Select
                name={field.name}
                value={field.value}
                items={NOTE_MONTHS}
                onValueChange={(next) => {
                  if (
                    next !== null &&
                    NOTE_MONTHS.some((item) => item.value === next)
                  )
                    field.onChange(next)
                }}
              >
                <SelectTrigger
                  ref={field.ref}
                  id={monthId}
                  aria-invalid={fieldState.invalid}
                  className="w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectGroup>
                    {NOTE_MONTHS.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <Controller
          name="text"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={textId}>Note</FieldLabel>
              <Textarea
                {...field}
                id={textId}
                rows={3}
                placeholder="What drove the variance, and is it one off?"
                aria-invalid={fieldState.invalid}
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
      </FieldGroup>
      <Button type="submit" variant="outline" className="self-end">
        {UI_ICONS.send}
        Add Note
      </Button>
    </form>
  )
}
