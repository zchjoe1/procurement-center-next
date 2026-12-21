"use client"

import { Controller } from "react-hook-form"

import { FieldGroup, FieldSeparator } from "@/components/ui/field"

import {
  LANDING_VIEW_OPTIONS,
  PROFILE_DIALOG_SURFACE,
  THEME_OPTIONS,
} from "./data"
import {
  ProfileSelectField,
  SettingRow,
} from "./user-profile-dialog-fields"
import { MailVoucherSection } from "./user-profile-dialog-mail-section"
import {
  SETTINGS_FIELD_GROUP_CLASS,
  type SettingsControl,
} from "./user-profile-dialog-shared"

export function PreferencesTabContent({ control }: { control: SettingsControl }) {
  return (
    <FieldGroup className={SETTINGS_FIELD_GROUP_CLASS}>
      <Controller
        name="theme"
        control={control}
        render={({ field, fieldState }) => (
          <SettingRow
            title={PROFILE_DIALOG_SURFACE.themeLabel}
            description={PROFILE_DIALOG_SURFACE.themeDescription}
            labelFor="profile-theme"
            fieldState={fieldState}
          >
            <ProfileSelectField
              id="profile-theme"
              options={THEME_OPTIONS}
              {...field}
              invalid={fieldState.invalid}
            />
          </SettingRow>
        )}
      />

      <Controller
        name="landingView"
        control={control}
        render={({ field, fieldState }) => (
          <SettingRow
            title={PROFILE_DIALOG_SURFACE.landingLabel}
            description={PROFILE_DIALOG_SURFACE.landingDescription}
            labelFor="profile-landing"
            fieldState={fieldState}
          >
            <ProfileSelectField
              id="profile-landing"
              options={LANDING_VIEW_OPTIONS}
              {...field}
              invalid={fieldState.invalid}
            />
          </SettingRow>
        )}
      />
      <FieldSeparator />

      <MailVoucherSection />
    </FieldGroup>
  )
}
