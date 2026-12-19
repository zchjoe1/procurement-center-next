import {
  useEffect,
  useRef,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react"

import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import { Button } from "@/components/ui/button"
import {
  SheetClose,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"

import type { Line } from "./data"
import { lineSchema } from "./form-schemas"
import { UI_ICONS } from "./icons"
import {
  draftOf,
  LineFormFields,
  NEW_LINE,
  valuesOf,
  type LineValues,
} from "./line-form-fields"
import { CloseButton } from "./line-sheet-parts"
import {
  FORM_ID,
  PREFIX,
  SHEET_BODY,
  SHEET_FOOTER,
  type SheetActions,
} from "./line-sheet-shared"

// ── Form ──

function FormShell({
  title,
  description,
  bodyRef,
  onSubmit,
  back,
  submitLabel,
  submitIcon,
  children,
}: {
  title: string
  description: string
  bodyRef: RefObject<HTMLDivElement | null>
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  /** Present when a view opened the form: returns to it. */
  back?: () => void
  submitLabel: string
  submitIcon?: ReactNode
  children: ReactNode
}) {
  return (
    <>
      <div className="flex shrink-0 flex-col gap-0.5 border-b px-5 py-3">
        <div className="flex items-center justify-between gap-2">
          <SheetTitle className="min-w-0">{title}</SheetTitle>
          {/* Centred on the title line; -mt-1 lifts its ink to the cap line. */}
          <CloseButton className="-mt-1" />
        </div>
        <SheetDescription>{description}</SheetDescription>
      </div>

      <form
        id={FORM_ID}
        noValidate
        onSubmit={onSubmit}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div ref={bodyRef} className={SHEET_BODY}>
          <div className="flex flex-col gap-5 p-4">{children}</div>
        </div>
        {/* The footer is a muted band: its secondary buttons are outlined. */}
        <div className={SHEET_FOOTER}>
          {back ? (
            <Button
              type="button"
              variant="outline"
              className="me-auto"
              onClick={back}
            >
              Back
            </Button>
          ) : null}
          <SheetClose
            render={
              <Button
                type="button"
                variant="outline"
                className={back ? undefined : "ms-auto"}
              />
            }
          >
            Cancel
          </SheetClose>
          <Button type="submit">
            {submitIcon}
            {submitLabel}
          </Button>
        </div>
      </form>
    </>
  )
}

export function LineForm({
  line,
  from,
  preset,
  actions,
}: {
  /** null is Add Line. */
  line: Line | null
  from?: string
  preset?: Partial<LineValues>
  actions: SheetActions
}) {
  // shadcn's form pattern: React Hook Form on the schema's resolver. Errors
  // stay hidden until a save is refused, then follow every change; the first
  // refused field takes the focus.
  const form = useForm<LineValues>({
    resolver: zodResolver(lineSchema),
    defaultValues: line ? valuesOf(line) : { ...NEW_LINE, ...preset },
  })
  const bodyRef = useRef<HTMLDivElement>(null)

  // Opened from a view inside an open sheet, initialFocus never runs again.
  useEffect(() => {
    bodyRef.current
      ?.querySelector<HTMLElement>(`#${PREFIX}-name`)
      ?.focus({ preventScroll: true })
  }, [])

  const submit = form.handleSubmit((values) => {
    if (line) actions.onSaveLine(line.id, draftOf(values))
    else actions.onCreateLine(draftOf(values))
  })

  return (
    <FormShell
      title={line ? "Edit Line" : "Add Line"}
      description={
        line
          ? `${line.name}. Spend to date stays as billed.`
          : "Budget is built from hours, licenses and a fee."
      }
      bodyRef={bodyRef}
      onSubmit={submit}
      back={from ? () => actions.onBackToView(from) : undefined}
      submitLabel={line ? "Save Changes" : "Add Line"}
      submitIcon={line ? null : UI_ICONS.plus}
    >
      <LineFormFields idPrefix={PREFIX} form={form} line={line} />
    </FormShell>
  )
}
