import type { ReactNode } from "react"
import type { Granularity, LayerKey, RangeKey, ViewKey } from "./data"
import {
  CircleCheckIcon,
  AlertCircleIcon,
  ChevronDownIcon,
  Settings2Icon,
  MoreHorizontalIcon,
  DownloadIcon,
  TableIcon,
  FileTextIcon,
  Undo2Icon,
  TrendingUp,
  TrendingDown,
  ArrowUpDownIcon,
  BarChart3Icon,
  ClockIcon,
  CalendarIcon,
  HistoryIcon,
  Columns3Icon,
  Columns2Icon,
  ArrowUpIcon,
  ArrowDownIcon,
  ActivityIcon,
  WalletIcon,
  ShieldCheckIcon,
} from "lucide-react"

/** The success toast glyph, shared by every confirmation the block raises. */
export const TOAST_SUCCESS_ICON = (
  <CircleCheckIcon className="size-4 text-success" aria-hidden="true" />
)

/** The error toast glyph, so a failed copy reads like every other toast. */
export const TOAST_ERROR_ICON = (
  <AlertCircleIcon className="size-4 text-destructive" aria-hidden="true" />
)

/** Chrome glyphs, unsized: the owning Badge, Button or menu item sizes them. */
// prettier-ignore
export const UI_ICONS = {
  chevron:  <ChevronDownIcon className="text-muted-foreground" aria-hidden="true" />,
  display:  <Settings2Icon aria-hidden="true" />,
  more:     <MoreHorizontalIcon aria-hidden="true" />,
  download: <DownloadIcon aria-hidden="true" />,
  table:    <TableIcon aria-hidden="true" />,
  summary:  <FileTextIcon aria-hidden="true" />,
  reset:    <Undo2Icon aria-hidden="true" />,
  up:       <TrendingUp aria-hidden="true" />,
  down:     <TrendingDown aria-hidden="true" />,
}

// In and out for Flows, a rising set of columns for the bridge.
// prettier-ignore
export const VIEW_ICONS: Record<ViewKey, ReactNode> = {
  flows:     <ArrowUpDownIcon aria-hidden="true" />,
  waterfall: <BarChart3Icon aria-hidden="true" />,
}

// prettier-ignore
export const RANGE_ICONS: Record<RangeKey, ReactNode> = {
  "6m":  <ClockIcon aria-hidden="true" />,
  ytd:   <CalendarIcon aria-hidden="true" />,
  "12m": <HistoryIcon aria-hidden="true" />,
}

// Finer columns, then coarser ones.
// prettier-ignore
export const GRANULARITY_ICONS: Record<Granularity, ReactNode> = {
  month:   <Columns3Icon aria-hidden="true" />,
  quarter: <Columns2Icon aria-hidden="true" />,
}

// prettier-ignore
export const LAYER_ICONS: Record<LayerKey, ReactNode> = {
  inflow:  <ArrowUpIcon aria-hidden="true" />,
  outflow: <ArrowDownIcon aria-hidden="true" />,
  net:     <ActivityIcon aria-hidden="true" />,
  balance: <WalletIcon aria-hidden="true" />,
  reserve: <ShieldCheckIcon aria-hidden="true" />,
}
