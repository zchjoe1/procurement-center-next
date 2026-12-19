import { CircleAlertIcon, CircleCheckIcon } from "lucide-react"

/** The toast state glyphs, so every toast on the dashboard reads alike. */
export const TOAST_SUCCESS_ICON = (
  <CircleCheckIcon className="size-4 text-success" aria-hidden="true" />
)

export const TOAST_ERROR_ICON = (
  <CircleAlertIcon className="size-4 text-destructive" aria-hidden="true" />
)
