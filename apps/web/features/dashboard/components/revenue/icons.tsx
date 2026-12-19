import {
  CalendarIcon,
  Settings2Icon,
  ChevronDownIcon,
  TrendingUp,
  TrendingDown,
  RefreshCwIcon,
  MoreHorizontalIcon,
  DownloadIcon,
  TableIcon,
  FileTextIcon,
  RotateCcwIcon,
  CalendarDaysIcon,
  LayersIcon,
  BarChart3Icon,
  TagIcon,
  TargetIcon,
  Grid2x2Icon,
} from "lucide-react"

// prettier-ignore
export const UI_ICONS = {
  calendar: <CalendarIcon aria-hidden="true" />,
  display:  <Settings2Icon aria-hidden="true" />,
  chevron:  <ChevronDownIcon aria-hidden="true" />,
  up:       <TrendingUp aria-hidden="true" />,
  down:     <TrendingDown aria-hidden="true" />,
  refresh:  <RefreshCwIcon aria-hidden="true" />,
  more:     <MoreHorizontalIcon aria-hidden="true" />,
  download: <DownloadIcon aria-hidden="true" />,
  table:    <TableIcon aria-hidden="true" />,
  summary:  <FileTextIcon aria-hidden="true" />,
  reset:    <RotateCcwIcon aria-hidden="true" />,
}

// prettier-ignore
export const RANGE_ICONS = {
  "3m":  <CalendarIcon aria-hidden="true" />,
  "6m":  <CalendarDaysIcon aria-hidden="true" />,
}

// prettier-ignore
export const DISPLAY_ICONS = {
  plans:     <LayersIcon aria-hidden="true" />,
  total:     <BarChart3Icon aria-hidden="true" />,
  values:    <TagIcon aria-hidden="true" />,
  forecast:  <TargetIcon aria-hidden="true" />,
  gridlines: <Grid2x2Icon aria-hidden="true" />,
}
