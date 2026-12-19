import { PlusIcon, Trash2Icon, PencilIcon, EyeIcon, EllipsisVerticalIcon, XIcon, CopyIcon, CheckIcon, DownloadIcon, SearchIcon, SearchXIcon, Columns3Icon, RotateCcwIcon, ListFilterIcon, FunnelXIcon, StoreIcon, GlobeIcon, CalendarIcon, UsersIcon, TargetIcon, TrendingUp, MinusIcon, ChevronsUpDownIcon, TriangleAlertIcon, AlertCircleIcon, ListChecksIcon, TagIcon, TableIcon, FileSpreadsheetIcon, ChevronUpIcon, ChevronDownIcon, CircleCheckIcon } from "lucide-react";

// One place for the block's glyphs; owners (Button, menu items) size them.
// prettier-ignore
export const UI_ICONS = {
  plus:        <PlusIcon aria-hidden="true" />,
  trash:       <Trash2Icon aria-hidden="true" />,
  edit:        <PencilIcon aria-hidden="true" />,
  view:        <EyeIcon aria-hidden="true" />,
  more:        <EllipsisVerticalIcon aria-hidden="true" />,
  close:       <XIcon aria-hidden="true" />,
  copy:        <CopyIcon aria-hidden="true" />,
  check:       <CheckIcon aria-hidden="true" />,
  download:    <DownloadIcon aria-hidden="true" />,
  search:      <SearchIcon aria-hidden="true" />,
  searchEmpty: <SearchXIcon aria-hidden="true" />,
  columns:     <Columns3Icon aria-hidden="true" />,
  reset:       <RotateCcwIcon aria-hidden="true" />,
  filter:      <ListFilterIcon aria-hidden="true" />,
  clearFilter: <FunnelXIcon aria-hidden="true" />,
  store:       <StoreIcon aria-hidden="true" />,
  globe:       <GlobeIcon aria-hidden="true" />,
  calendar:    <CalendarIcon aria-hidden="true" />,
  owner:       <UsersIcon aria-hidden="true" />,
  target:      <TargetIcon aria-hidden="true" />,
  trend:       <TrendingUp aria-hidden="true" />,
  collapse:    <MinusIcon aria-hidden="true" />,
  expand:      <ChevronsUpDownIcon aria-hidden="true" />,
  warning:     <TriangleAlertIcon aria-hidden="true" />,
  error:       <AlertCircleIcon aria-hidden="true" />,
  checklist:   <ListChecksIcon aria-hidden="true" />,
  format:      <TagIcon aria-hidden="true" />,
  table:       <TableIcon aria-hidden="true" />,
  spreadsheet: <FileSpreadsheetIcon aria-hidden="true" />,
  previous:    <ChevronUpIcon aria-hidden="true" />,
  next:        <ChevronDownIcon aria-hidden="true" />,
}

/** Labelled buttons fold to squares on a phone. */
export const ICON_ON_PHONE = "max-sm:aspect-square max-sm:px-0"

/** The toast state glyphs, so every toast reads alike. */
export const TOAST_SUCCESS_ICON = (
  <CircleCheckIcon className="text-success size-4" aria-hidden="true" />
)

export const TOAST_ERROR_ICON = (
  <AlertCircleIcon className="text-destructive size-4" aria-hidden="true" />
)