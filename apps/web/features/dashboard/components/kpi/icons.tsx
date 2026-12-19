import {
  BoxesIcon,
  CalendarIcon,
  CalendarRangeIcon,
  HistoryIcon,
  MoreHorizontalIcon,
  PackagePlusIcon,
  ReceiptTextIcon,
  ShieldAlertIcon,
  TrendingDown,
  TrendingUp,
} from "lucide-react"

// One place for the KPI row's glyphs, from ReUI solution-bookings-4; owners
// (Button, menu items, the icon tile) size them.

/** Sizes a bare element from the map below, which renders at 24px alone. */
export const GLYPH = "flex shrink-0 [&_svg]:size-3.5"

// prettier-ignore
export const UI_ICONS = {
  more:        <MoreHorizontalIcon aria-hidden="true" />,
  history:     <HistoryIcon aria-hidden="true" />,
  calendar:    <CalendarIcon aria-hidden="true" />,
  months:      <CalendarRangeIcon aria-hidden="true" />,
  up:          <TrendingUp aria-hidden="true" />,
  down:        <TrendingDown aria-hidden="true" />,
  // The dashboard's four inventory/procurement glyphs, one per figure.
  revenue:     <BoxesIcon aria-hidden="true" />,
  margin:      <PackagePlusIcon aria-hidden="true" />,
  runway:      <ShieldAlertIcon aria-hidden="true" />,
  collections: <ReceiptTextIcon aria-hidden="true" />,
}
