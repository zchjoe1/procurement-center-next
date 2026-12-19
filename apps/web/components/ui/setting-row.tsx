"use client"

import type { ReactNode } from "react"
import { cn } from "cn"

import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldSeparator,
  FieldTitle,
} from "@/components/ui/field"

/**
 * 设置页行卡，照 Signal `settings/components/setting-row.tsx`：
 * 桌面（@md 容器）左标签说明、右控件贴右，窄屏纵向堆叠；行间用 FieldSeparator。
 */
export function SettingRow({
  title,
  description,
  children,
  last = false,
  compact = false,
  stacked = false,
  labelFor,
  contentClassName,
  titleAddon,
}: {
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  last?: boolean
  compact?: boolean
  stacked?: boolean
  labelFor?: string
  contentClassName?: string
  titleAddon?: ReactNode
}) {
  return (
    <>
      <Field
        orientation={stacked ? "vertical" : "responsive"}
        className="gap-4 px-4 py-4"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 @md/field-group:max-w-sm">
          <div className="flex flex-wrap items-center gap-2">
            {labelFor ? (
              <FieldLabel htmlFor={labelFor} className="text-sm leading-none">
                {title}
              </FieldLabel>
            ) : (
              <FieldTitle className="text-sm font-medium">{title}</FieldTitle>
            )}
            {titleAddon}
          </div>

          {description ? (
            <FieldDescription className="text-xs">{description}</FieldDescription>
          ) : null}
        </div>

        <FieldContent
          className={cn(
            "w-full min-w-0 @md/field-group:flex-1",
            stacked
              ? "max-w-none"
              : compact
                ? "@md/field-group:max-w-[17rem] @md/field-group:shrink-0"
                : "@md/field-group:max-w-[34rem]",
            !stacked && "@md/field-group:ml-auto",
            contentClassName
          )}
        >
          <div
            className={cn(
              "flex w-full justify-start",
              stacked ? "justify-start" : "@md/field-group:justify-end"
            )}
          >
            {children}
          </div>
        </FieldContent>
      </Field>

      {!last ? <FieldSeparator /> : null}
    </>
  )
}
