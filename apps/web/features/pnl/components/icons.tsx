import {
  PlusIcon,
  Trash2Icon,
  Columns3Icon,
  RotateCcwIcon,
  TargetIcon,
  ArrowUpDownIcon,
  EllipsisVerticalIcon,
  EyeIcon,
  PencilIcon,
  CopyIcon,
  XIcon,
  ChevronsUpDownIcon,
  MinusIcon,
  SearchIcon,
  SearchXIcon,
  ListFilterIcon,
  FunnelXIcon,
  AlertCircleIcon,
  ListChecksIcon,
  SlidersHorizontalIcon,
  DownloadIcon,
  TableIcon,
  FileSpreadsheetIcon,
  UsersIcon,
  LayersIcon,
  ChartColumnIcon,
  MessageSquareTextIcon,
  CalendarIcon,
  SendIcon,
  CheckIcon,
  CircleDashedIcon,
  CircleCheckIcon,
  CircleAlertIcon,
  TriangleAlertIcon,
} from "lucide-react"

// One place for the block's glyphs; owners (Button, menu items) size them.
// prettier-ignore
export const UI_ICONS = {
  plus:        <PlusIcon aria-hidden="true" />,
  trash:       <Trash2Icon aria-hidden="true" />,
  columns:     <Columns3Icon aria-hidden="true" />,
  reset:       <RotateCcwIcon aria-hidden="true" />,
  target:      <TargetIcon aria-hidden="true" />,
  variance:    <ArrowUpDownIcon aria-hidden="true" />,
  more:        <EllipsisVerticalIcon aria-hidden="true" />,
  view:        <EyeIcon aria-hidden="true" />,
  edit:        <PencilIcon aria-hidden="true" />,
  copy:        <CopyIcon aria-hidden="true" />,
  close:       <XIcon aria-hidden="true" />,
  expand:      <ChevronsUpDownIcon aria-hidden="true" />,
  collapse:    <MinusIcon aria-hidden="true" />,
  search:      <SearchIcon aria-hidden="true" />,
  searchEmpty: <SearchXIcon aria-hidden="true" />,
  filter:      <ListFilterIcon aria-hidden="true" />,
  clearFilter: <FunnelXIcon aria-hidden="true" />,
  error:       <AlertCircleIcon aria-hidden="true" />,
  checklist:   <ListChecksIcon aria-hidden="true" />,
  sliders:     <SlidersHorizontalIcon aria-hidden="true" />,
  download:    <DownloadIcon aria-hidden="true" />,
  table:       <TableIcon aria-hidden="true" />,
  spreadsheet: <FileSpreadsheetIcon aria-hidden="true" />,
  owner:       <UsersIcon aria-hidden="true" />,
  layers:      <LayersIcon aria-hidden="true" />,
  chart:       <ChartColumnIcon aria-hidden="true" />,
  note:        <MessageSquareTextIcon aria-hidden="true" />,
  calendar:    <CalendarIcon aria-hidden="true" />,
  send:        <SendIcon aria-hidden="true" />,
  check:       <CheckIcon aria-hidden="true" />,
  pending:     <CircleDashedIcon aria-hidden="true" />,
}

/** The variance glyphs: cells, filters, menus and readouts. */
// prettier-ignore
export const TONE_ICONS = {
  fav:    <CircleCheckIcon aria-hidden="true" />,
  within: <CircleDashedIcon aria-hidden="true" />,
  unfav:  <CircleAlertIcon aria-hidden="true" />,
}

/** The toast state glyph, so every toast reads alike. */
export const TOAST_SUCCESS_ICON = (
  <CircleCheckIcon className="size-4 text-success" aria-hidden="true" />
)

export const TOAST_WARNING_ICON = (
  <TriangleAlertIcon className="size-4 text-warning" aria-hidden="true" />
)
