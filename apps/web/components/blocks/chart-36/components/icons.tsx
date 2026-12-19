import {
  ChartColumnIcon,
  MoreHorizontalIcon,
  RefreshCwIcon,
  CalendarClockIcon,
  TargetIcon,
  DownloadIcon,
  TableIcon,
  FileTextIcon,
  ReceiptTextIcon,
  AlertCircleIcon,
  TrendingUp,
  TrendingDown,
  ArrowUpIcon,
  ArrowDownIcon,
  LockIcon,
  CircleCheckIcon,
} from "lucide-react"

/** Chrome glyphs, unsized: the owning Button, menu item or tile sizes them. */
// prettier-ignore
export const UI_ICONS = {
  ledger:   <ChartColumnIcon aria-hidden="true" />,
  more:     <MoreHorizontalIcon aria-hidden="true" />,
  sync:     <RefreshCwIcon aria-hidden="true" />,
  forecast: <CalendarClockIcon aria-hidden="true" />,
  target:   <TargetIcon aria-hidden="true" />,
  download: <DownloadIcon aria-hidden="true" />,
  table:    <TableIcon aria-hidden="true" />,
  summary:  <FileTextIcon aria-hidden="true" />,
  empty:    <ReceiptTextIcon aria-hidden="true" />,
  error:    <AlertCircleIcon aria-hidden="true" />,
}

/** Direction glyphs at the house glyph size, for a tooltip row's slot. */
// prettier-ignore
export const TREND_ICONS = {
  up:   <TrendingUp className="size-4" aria-hidden="true" />,
  down: <TrendingDown className="size-4" aria-hidden="true" />,
}

/** A stat's change cue: which way the figure just moved. */
// prettier-ignore
export const CUE_ICONS = {
  up:   <ArrowUpIcon className="size-4" aria-hidden="true" />,
  down: <ArrowDownIcon className="size-4" aria-hidden="true" />,
}

/** The entry strip's glyphs for the events that are not entries. */
// prettier-ignore
export const EVENT_ICONS = {
  reforecast: <CalendarClockIcon className="size-4" aria-hidden="true" />,
  close:      <LockIcon className="size-4" aria-hidden="true" />,
}

export const TOAST_SUCCESS_ICON = (
  <CircleCheckIcon className="size-4 text-success" aria-hidden="true" />
)

export const TOAST_ERROR_ICON = (
  <AlertCircleIcon className="size-4 text-destructive" aria-hidden="true" />
)
