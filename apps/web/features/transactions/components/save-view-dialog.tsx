import { type RefObject } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { cn } from "cn"
import { Controller, useForm } from "react-hook-form"
import * as z from "zod"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"

import { FIELD_LABEL_LINE } from "./value-faces"

/** Centred by layout, not the stock -50% translate: an odd height lands that on
 *  a half pixel and smears every 1px separator across two rows. */
export const CRISP_CENTER = "inset-0 m-auto h-fit translate-x-0 translate-y-0"

const MAX_NAME = 32

export type SaveViewDialogLabels = {
  title: string
  description: string
  nameLabel: string
  placeholder: string
  cancel: string
  save: string
  nameRequired: string
  nameTooLong: (max: number) => string
  nameTaken: string
}

export const DEFAULT_SAVE_VIEW_LABELS: SaveViewDialogLabels = {
  title: "Save View",
  description: "Keeps these filters one click away.",
  nameLabel: "Name",
  placeholder: "US blocks this week",
  cancel: "Cancel",
  save: "Save View",
  nameRequired: "Give the view a name.",
  nameTooLong: (max) => `Keep the name to ${max} characters.`,
  nameTaken: "A view with this name already exists.",
}

/** A view's name: given, short enough for the views menu, and not one the
 *  menu already lists, whatever its case. */
const viewNameSchema = (takenNames: string[], labels: SaveViewDialogLabels) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, labels.nameRequired)
      .max(MAX_NAME, labels.nameTooLong(MAX_NAME))
      .refine(
        (name) =>
          !takenNames.some(
            (taken) => taken.toLowerCase() === name.toLowerCase()
          ),
        labels.nameTaken
      ),
  })

function SaveViewForm({
  takenNames,
  onSave,
  labels,
}: {
  takenNames: string[]
  onSave: (name: string) => void
  labels: SaveViewDialogLabels
}) {
  // React Hook Form with the schema's resolver, shadcn's form pattern: it
  // validates on submit, then on every change, and focuses the name it
  // refuses.
  const form = useForm<z.infer<ReturnType<typeof viewNameSchema>>>({
    resolver: zodResolver(viewNameSchema(takenNames, labels)),
    defaultValues: { name: "" },
  })

  return (
    <form
      id="devops-2-view-form"
      noValidate
      onSubmit={form.handleSubmit((values) => onSave(values.name))}
      className="flex flex-col gap-6"
    >
      <DialogHeader>
        <DialogTitle>{labels.title}</DialogTitle>
        <DialogDescription>
          {labels.description}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup>
        <Controller
          name="name"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="devops-2-view-name">{labels.nameLabel}</FieldLabel>
              <Input
                {...field}
                id="devops-2-view-name"
                placeholder={labels.placeholder}
                aria-invalid={fieldState.invalid}
                autoComplete="off"
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
      </FieldGroup>

      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          {labels.cancel}
        </DialogClose>
        <Button type="submit">{labels.save}</Button>
      </DialogFooter>
    </form>
  )
}

export function SaveViewDialog({
  formKey,
  open,
  onOpenChange,
  takenNames,
  returnFocus,
  onSave,
  labels = DEFAULT_SAVE_VIEW_LABELS,
}: {
  formKey: number
  open: boolean
  onOpenChange: (open: boolean) => void
  takenNames: string[]
  returnFocus: RefObject<HTMLElement | null>
  onSave: (name: string) => void
  labels?: SaveViewDialogLabels
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(CRISP_CENTER, "sm:max-w-md", FIELD_LABEL_LINE)}
        finalFocus={() => returnFocus.current ?? true}
      >
        <SaveViewForm
          key={formKey}
          takenNames={takenNames}
          onSave={onSave}
          labels={labels}
        />
      </DialogContent>
    </Dialog>
  )
}
