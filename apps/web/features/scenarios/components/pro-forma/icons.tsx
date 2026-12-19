import {
  PlusIcon,
  Trash2Icon,
  Columns3Icon,
  RotateCcwIcon,
  CalendarIcon,
  TicketPercentIcon,
  Building2Icon,
  EyeIcon,
  EllipsisVerticalIcon,
  PencilIcon,
  CopyIcon,
  XIcon,
  ChevronsUpDownIcon,
  MinusIcon,
  CircleCheckIcon,
  TriangleAlertIcon,
} from "lucide-react"

// One place for the block's glyphs; owners (Button, menu items) size them.
// prettier-ignore
export const UI_ICONS = {
  plus:     <PlusIcon aria-hidden="true" />,
  trash:    <Trash2Icon aria-hidden="true" />,
  columns:  <Columns3Icon aria-hidden="true" />,
  reset:    <RotateCcwIcon aria-hidden="true" />,
  monthly:  <CalendarIcon aria-hidden="true" />,
  growth:   <TicketPercentIcon aria-hidden="true" />,
  returns:  <Building2Icon aria-hidden="true" />,
  focus:    <EyeIcon aria-hidden="true" />,
  view:     <EyeIcon aria-hidden="true" />,
  more:     <EllipsisVerticalIcon aria-hidden="true" />,
  edit:     <PencilIcon aria-hidden="true" />,
  copy:     <CopyIcon aria-hidden="true" />,
  close:    <XIcon aria-hidden="true" />,
  expand:   <ChevronsUpDownIcon aria-hidden="true" />,
  collapse: <MinusIcon aria-hidden="true" />,
}

/** The toast state glyph, so every toast reads alike. */
export const TOAST_SUCCESS_ICON = (
  <CircleCheckIcon className="size-4 text-success" aria-hidden="true" />
)

export const TOAST_WARNING_ICON = (
  <TriangleAlertIcon className="size-4 text-warning" aria-hidden="true" />
)
