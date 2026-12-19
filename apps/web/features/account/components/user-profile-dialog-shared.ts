import { type FieldErrors, type Control } from "react-hook-form"

import {
  LANDING_VIEW_OPTIONS,
  LANDING_STORAGE_KEY,
  PROFILE_DIALOG_TABS,
  THEME_OPTIONS,
} from "./data"
import { TAB_FIELDS, type AccountSettingsValues } from "./form-schemas"

export const DIALOG_INSET_SEPARATOR_CLASS = "border-border w-full"

/** Field labels one line tall, 12px, as reui.io draws the block. The installed
 *  FieldLabel passes `leading-snug` to its Label, and through cn() that
 *  outranks the Label's own `leading-none`, so every label came out 17px and
 *  each row 5px taller. Scoped to `label` so FieldTitle (a div with the same
 *  slot, "Public details") keeps its line, as on reui.io. */
export const FIELD_LABEL_LINE = "[&_label[data-slot=field-label]]:leading-none"

export const FORM_ID = "account-settings-form"

/** 偏好表单的初始值：主题取 next-themes 当前值（由调用方传入），落地页
 *  取 localStorage 的已存值。 */
export function preferenceDefaults(theme: string): AccountSettingsValues {
  let landingView = LANDING_VIEW_OPTIONS[0].value
  if (typeof window !== "undefined") {
    const saved = window.localStorage.getItem(LANDING_STORAGE_KEY)
    if (saved && LANDING_VIEW_OPTIONS.some((item) => item.value === saved)) {
      landingView = saved
    }
  }
  const themeValue = THEME_OPTIONS.some((item) => item.value === theme)
    ? theme
    : THEME_OPTIONS[0].value
  return { theme: themeValue, landingView }
}

/** The first field a save refused, in the order the rail and its tabs show
 *  them, and the tab it is on. */
export function firstRefused(errors: FieldErrors<AccountSettingsValues>) {
  for (const { value: tab } of PROFILE_DIALOG_TABS) {
    const name = TAB_FIELDS[tab].find((field) => errors[field])
    if (name) return { tab, name }
  }
  return null
}

export type SettingsControl = Control<AccountSettingsValues>

export const SETTINGS_FIELD_GROUP_CLASS = "gap-4! py-5"
