"use client"

import { type ReactNode } from "react"

import { type ControllerFieldState, type RefCallBack } from "react-hook-form"

import { cn } from "cn"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { type ProfileSelectOption } from "./data"

interface SettingRowProps {
  title: string
  description?: ReactNode
  children: ReactNode
  labelFor?: string
  titleAddon?: ReactNode
  className?: string
  /** md+ grid: vertical alignment of label vs control (default center). Use start for tall blocks (textarea, multi-field). */
  valign?: "start" | "center"
  /** The row's own field, when the row is one: its error shows under the
   *  control. A row of several fields leaves it to theirs. */
  fieldState?: ControllerFieldState
}

export function SettingRow({
  title,
  description,
  children,
  labelFor,
  titleAddon,
  className,
  valign = "center",
  fieldState,
}: SettingRowProps) {
  return (
    <Field
      orientation="responsive"
      data-invalid={fieldState?.invalid}
      className={cn(
        /* Keep row internals aligned with the settings stack. */
        "gap-4! px-6 py-0",
        "@md/field-group:grid @md/field-group:grid-cols-[minmax(8.25rem,0.74fr)_minmax(0,1.26fr)]",
        valign === "center"
          ? "@md/field-group:items-center @md/field-group:has-[>[data-slot=field-content]]:items-center!"
          : "@md/field-group:items-start",
        className
      )}
    >
      <div className="flex w-full min-w-0 flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          {labelFor ? (
            <FieldLabel htmlFor={labelFor}>
              <span className="capitalize">{title}</span>
            </FieldLabel>
          ) : (
            <FieldTitle>
              <span className="capitalize">{title}</span>
            </FieldTitle>
          )}
          {titleAddon}
        </div>

        {description ? (
          <FieldDescription>{description}</FieldDescription>
        ) : null}
      </div>

      <FieldContent className="w-full max-w-none min-w-0">
        <div
          className={cn(
            "flex w-full min-w-0 justify-start",
            valign === "center" ? "items-center" : "items-start"
          )}
        >
          {children}
        </div>
        {fieldState?.invalid && <FieldError errors={[fieldState.error]} />}
      </FieldContent>
    </Field>
  )
}

/** What a picker, a switch or an upload takes from its Controller, spread as
 *  `{...field}`: the ref goes on the control that takes focus. */
type ControlFieldProps<Value> = {
  value: Value
  onChange: (value: Value) => void
  onBlur: () => void
  ref: RefCallBack
}

export function ProfileSelectField({
  id,
  options,
  invalid,
  value,
  onChange,
  onBlur,
  ref,
}: ControlFieldProps<string> & {
  id: string
  options: ProfileSelectOption[]
  invalid: boolean
}) {
  // The block's Select holds the whole option; the form keeps its value.
  const selected = options.find((option) => option.value === value)

  return (
    <Select
      value={selected ?? null}
      onValueChange={(option) => {
        if (option) onChange(option.value)
      }}
      items={options}
      isItemEqualToValue={(a, b) => a.value === b.value}
      modal={false}
    >
      <SelectTrigger
        ref={ref}
        id={id}
        onBlur={onBlur}
        aria-invalid={invalid}
        className="w-full gap-2 rounded-lg border border-input px-4 py-2 font-normal text-foreground shadow-none"
      >
        <SelectValue>
          {(item: ProfileSelectOption | null) => item?.label ?? null}
        </SelectValue>
      </SelectTrigger>

      <SelectContent
        align="start"
        alignItemWithTrigger={false}
        side="bottom"
        sideOffset={4}
      >
        <SelectGroup>
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option}
              className="rounded-sm py-1.5 pr-8 pl-2.5"
            >
              <span className="flex min-w-0 flex-col items-start gap-px">
                <span className="truncate font-medium">{option.label}</span>
                <small className="truncate text-xs text-muted-foreground">
                  {option.description}
                </small>
              </span>
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
