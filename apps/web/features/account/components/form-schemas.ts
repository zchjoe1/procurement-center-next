import * as z from "zod"

import {
  LANDING_VIEW_OPTIONS,
  THEME_OPTIONS,
  type ProfileDialogTab,
  type ProfileSelectOption,
} from "./data"

/**
 * 账号设置表单（原 ReUI Dialog 10 五个 tab 已收敛为偏好设置两项；
 * 个人资料是只读信息，不走表单校验）。主题 value 与 next-themes 一致，
 * 落地页 value 是站内路由。
 */

const option = (options: ProfileSelectOption[]) =>
  z.enum(options.map((item) => item.value))

const preferences = {
  theme: option(THEME_OPTIONS),
  landingView: option(LANDING_VIEW_OPTIONS),
}

export const accountSettingsSchema = z.object({ ...preferences })

export type AccountSettingsValues = z.infer<typeof accountSettingsSchema>
type AccountSettingsField = keyof AccountSettingsValues

const fieldsOf = <T extends object>(shape: T) =>
  Object.keys(shape) as (keyof T & AccountSettingsField)[]

/** Each tab's fields, in the order the tab shows them. */
export const TAB_FIELDS: Record<ProfileDialogTab, AccountSettingsField[]> = {
  profile: [],
  preferences: fieldsOf(preferences),
}
