import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  MoreHorizontal,
  X,
} from "lucide-react"

// prettier-ignore
export const UI_ICONS = {
  close:    <X aria-hidden="true" />,
  copy:     <Copy aria-hidden="true" />,
  download: <Download aria-hidden="true" />,
  more:     <MoreHorizontal aria-hidden="true" />,
}

export const TOAST_SUCCESS_ICON = <CheckCircle2 aria-hidden="true" />

export const TOAST_ERROR_ICON = (
  <AlertCircle aria-hidden="true" className="text-destructive size-4" />
)
