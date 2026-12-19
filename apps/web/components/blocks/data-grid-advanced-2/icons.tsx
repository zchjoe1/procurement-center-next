// One place for the block's control glyphs; owners (Button, menu items) size them.
import { IconPlaceholder } from "./icon-placeholder"

// prettier-ignore
export const UI_ICONS = {
  close:       <IconPlaceholder lucide="XIcon"              tabler="IconX"                     hugeicons="Cancel01Icon"               phosphor="XIcon"                     remixicon="RiCloseLine"        aria-hidden="true" />,
  more:        <IconPlaceholder lucide="MoreHorizontalIcon" tabler="IconDots"                  hugeicons="MoreHorizontalCircle01Icon" phosphor="DotsThreeIcon"             remixicon="RiMoreLine"         aria-hidden="true" />,
  view:        <IconPlaceholder lucide="EyeIcon"            tabler="IconEye"                   hugeicons="ViewIcon"                   phosphor="EyeIcon"                   remixicon="RiEyeLine"          aria-hidden="true" />,
  edit:        <IconPlaceholder lucide="PencilIcon"         tabler="IconPencil"                hugeicons="PenIcon"                    phosphor="PencilIcon"                remixicon="RiPencilLine"       aria-hidden="true" />,
  refit:       <IconPlaceholder lucide="WrenchIcon"         tabler="IconTool"                  hugeicons="Wrench01Icon"               phosphor="WrenchIcon"                remixicon="RiToolsLine"        aria-hidden="true" />,
  open:        <IconPlaceholder lucide="StoreIcon"          tabler="IconBuildingStore"         hugeicons="Store01Icon"                phosphor="StorefrontIcon"            remixicon="RiStore2Line"       aria-hidden="true" />,
  copy:        <IconPlaceholder lucide="CopyIcon"           tabler="IconCopy"                  hugeicons="Copy01Icon"                 phosphor="CopyIcon"                  remixicon="RiFileCopyLine"     aria-hidden="true" />,
  duplicate:   <IconPlaceholder lucide="CopyPlusIcon"       tabler="IconCopyPlus"              hugeicons="Copy01Icon"                 phosphor="CopyIcon"                  remixicon="RiFileCopyLine"     aria-hidden="true" />,
  trash:       <IconPlaceholder lucide="Trash2Icon"         tabler="IconTrash"                 hugeicons="Delete02Icon"               phosphor="TrashIcon"                 remixicon="RiDeleteBinLine"    aria-hidden="true" />,
  plus:        <IconPlaceholder lucide="PlusIcon"           tabler="IconPlus"                  hugeicons="PlusSignIcon"               phosphor="PlusIcon"                  remixicon="RiAddLine"          aria-hidden="true" />,
  download:    <IconPlaceholder lucide="DownloadIcon"       tabler="IconDownload"              hugeicons="Download01Icon"             phosphor="DownloadSimpleIcon"        remixicon="RiDownload2Line"    aria-hidden="true" />,
  search:      <IconPlaceholder lucide="SearchIcon"         tabler="IconSearch"                hugeicons="Search01Icon"               phosphor="MagnifyingGlassIcon"       remixicon="RiSearchLine"       aria-hidden="true" />,
  searchEmpty: <IconPlaceholder lucide="SearchXIcon"        tabler="IconSearchOff"             hugeicons="SearchRemoveIcon"           phosphor="MagnifyingGlassMinusIcon"  remixicon="RiSearch2Line"      aria-hidden="true" />,
  columns:     <IconPlaceholder lucide="Columns3Icon"       tabler="IconColumns3"              hugeicons="Layout07Icon"               phosphor="ColumnsIcon"               remixicon="RiLayoutColumnLine" aria-hidden="true" />,
  settings:    <IconPlaceholder lucide="Settings2Icon"      tabler="IconAdjustmentsHorizontal" hugeicons="SlidersHorizontalIcon"      phosphor="SlidersHorizontalIcon"     remixicon="RiEqualizer2Line"   aria-hidden="true" />,
  reset:       <IconPlaceholder lucide="RotateCcwIcon"      tabler="IconRefresh"               hugeicons="UndoIcon"                   phosphor="ArrowCounterClockwiseIcon" remixicon="RiRefreshLine"      data-icon="inline-start" aria-hidden="true" />,
  filter:      <IconPlaceholder lucide="FilterIcon"         tabler="IconFilter"                hugeicons="FilterIcon"                 phosphor="FunnelIcon"                remixicon="RiFilterLine"       aria-hidden="true" />,
  clearAll:    <IconPlaceholder lucide="FunnelXIcon"        tabler="IconFilterOff"             hugeicons="FilterRemoveIcon"           phosphor="FunnelSimpleIcon"          remixicon="RiFilterOffLine"    aria-hidden="true" />,
  chevron:     <IconPlaceholder lucide="ChevronDownIcon"    tabler="IconChevronDown"           hugeicons="ArrowDown01Icon"            phosphor="CaretDownIcon"             remixicon="RiArrowDownSLine"   data-icon="inline-end" aria-hidden="true" />,
  info:        <IconPlaceholder lucide="InfoIcon"           tabler="IconInfoCircle"            hugeicons="InformationCircleIcon"      phosphor="InfoIcon"                  remixicon="RiInformationLine"  aria-hidden="true" />,
  expand:      <IconPlaceholder lucide="ChevronRightIcon"   tabler="IconChevronRight"          hugeicons="ArrowRight01Icon"           phosphor="CaretRightIcon"            remixicon="RiArrowRightSLine"  aria-hidden="true" />,
  previous:    <IconPlaceholder lucide="ChevronUpIcon"      tabler="IconChevronUp"             hugeicons="ArrowUp01Icon"              phosphor="CaretUpIcon"               remixicon="RiArrowUpSLine"     aria-hidden="true" />,
  next:        <IconPlaceholder lucide="ChevronDownIcon"    tabler="IconChevronDown"           hugeicons="ArrowDown01Icon"            phosphor="CaretDownIcon"             remixicon="RiArrowDownSLine"   aria-hidden="true" />,
  check:       <IconPlaceholder lucide="CheckIcon"          tabler="IconCheck"                 hugeicons="Tick02Icon"                 phosphor="CheckIcon"                 remixicon="RiCheckLine"        aria-hidden="true" />,
  globe:       <IconPlaceholder lucide="GlobeIcon"          tabler="IconWorld"                 hugeicons="Globe02Icon"                phosphor="GlobeIcon"                 remixicon="RiGlobalLine"       aria-hidden="true" />,
  calendar:    <IconPlaceholder lucide="CalendarIcon"       tabler="IconCalendarEvent"         hugeicons="Calendar04Icon"             phosphor="CalendarBlankIcon"         remixicon="RiCalendarLine"     aria-hidden="true" />,
  warning:     <IconPlaceholder lucide="TriangleAlertIcon"  tabler="IconAlertTriangle"         hugeicons="Alert02Icon"                phosphor="WarningIcon"               remixicon="RiAlertLine"        aria-hidden="true" />,
}

/** Direction glyphs beside a signed change; bare, so they carry the glyph size. */
// prettier-ignore
export const TREND_ICONS = {
  up:   <IconPlaceholder lucide="TrendingUp"   tabler="IconTrendingUp"   hugeicons="TradeUpIcon"   phosphor="TrendUpIcon"   remixicon="RiArrowRightUpLongLine"   className="size-4 shrink-0" aria-hidden="true" />,
  down: <IconPlaceholder lucide="TrendingDown" tabler="IconTrendingDown" hugeicons="TradeDownIcon" phosphor="TrendDownIcon" remixicon="RiArrowRightDownLongLine" className="size-4 shrink-0" aria-hidden="true" />,
}