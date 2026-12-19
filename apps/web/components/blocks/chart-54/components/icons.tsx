import type { ReactNode } from "react"

import { IconPlaceholder } from "@/components/blocks/data-grid-advanced-2/icon-placeholder"

import type { SortKey } from "./data"

/** The success toast glyph, shared by every confirmation the toolbar raises. */
export const TOAST_SUCCESS_ICON = (
  <IconPlaceholder
    lucide="CircleCheckIcon"
    tabler="IconCircleCheck"
    hugeicons="CheckmarkCircle02Icon"
    phosphor="CheckCircleIcon"
    remixicon="RiCheckboxCircleLine"
    className="text-success size-4"
    aria-hidden="true"
  />
)

/** The error toast glyph, so a blocked copy reads like every other toast. */
export const TOAST_ERROR_ICON = (
  <IconPlaceholder
    lucide="AlertCircleIcon"
    tabler="IconAlertCircle"
    hugeicons="AlertCircleIcon"
    phosphor="WarningCircleIcon"
    remixicon="RiErrorWarningLine"
    className="text-destructive size-4"
    aria-hidden="true"
  />
)

/** Chrome glyphs, unsized: the owning Button, Badge, tile or menu item sizes them. */
// prettier-ignore
export const UI_ICONS = {
  display:  <IconPlaceholder lucide="Settings2Icon"        tabler="IconAdjustmentsHorizontal" hugeicons="SlidersHorizontalIcon"      phosphor="SlidersHorizontalIcon"     remixicon="RiEqualizer2Line"         aria-hidden="true" />,
  more:     <IconPlaceholder lucide="MoreHorizontalIcon"   tabler="IconDots"                  hugeicons="MoreHorizontalCircle01Icon" phosphor="DotsThreeIcon"             remixicon="RiMoreLine"               aria-hidden="true" />,
  period:   <IconPlaceholder lucide="CalendarIcon"         tabler="IconCalendarEvent"         hugeicons="Calendar04Icon"             phosphor="CalendarBlankIcon"         remixicon="RiCalendarLine"           aria-hidden="true" />,
  download: <IconPlaceholder lucide="DownloadIcon"         tabler="IconDownload"              hugeicons="Download01Icon"             phosphor="DownloadSimpleIcon"        remixicon="RiDownload2Line"          aria-hidden="true" />,
  table:    <IconPlaceholder lucide="TableIcon"            tabler="IconTable"                 hugeicons="Table01Icon"                phosphor="TableIcon"                 remixicon="RiTableLine"              aria-hidden="true" />,
  summary:  <IconPlaceholder lucide="FileTextIcon"         tabler="IconFileText"              hugeicons="File02Icon"                 phosphor="FileTextIcon"              remixicon="RiFileTextLine"           aria-hidden="true" />,
  reset:    <IconPlaceholder lucide="RotateCcwIcon"        tabler="IconRefresh"               hugeicons="UndoIcon"                   phosphor="ArrowCounterClockwiseIcon" remixicon="RiRefreshLine"            aria-hidden="true" />,
  open:     <IconPlaceholder lucide="ChevronRightIcon"     tabler="IconChevronRight"          hugeicons="ArrowRight01Icon"           phosphor="CaretRightIcon"            remixicon="RiArrowRightSLine"        aria-hidden="true" />,
  up:       <IconPlaceholder lucide="TrendingUp"           tabler="IconTrendingUp"            hugeicons="TradeUpIcon"                phosphor="TrendUpIcon"               remixicon="RiArrowRightUpLongLine"   aria-hidden="true" />,
  down:     <IconPlaceholder lucide="TrendingDown"         tabler="IconTrendingDown"          hugeicons="TradeDownIcon"              phosphor="TrendDownIcon"             remixicon="RiArrowRightDownLongLine" aria-hidden="true" />,
  copy:     <IconPlaceholder lucide="CopyIcon"             tabler="IconCopy"                  hugeicons="Copy01Icon"                 phosphor="CopyIcon"                  remixicon="RiFileCopyLine"           aria-hidden="true" />,
  connect:  <IconPlaceholder lucide="DatabaseIcon"         tabler="IconDatabase"              hugeicons="Database02Icon"             phosphor="DatabaseIcon"              remixicon="RiDatabase2Line"          aria-hidden="true" />,
  retry:    <IconPlaceholder lucide="RefreshCwIcon"        tabler="IconRefresh"               hugeicons="RefreshIcon"                phosphor="ArrowsClockwiseIcon"       remixicon="RiRefreshLine"            aria-hidden="true" />,
  error:    <IconPlaceholder lucide="AlertCircleIcon"      tabler="IconAlertCircle"           hugeicons="AlertCircleIcon"            phosphor="WarningCircleIcon"         remixicon="RiErrorWarningLine"       aria-hidden="true" />,
}

/** Back out of a category's services; it leads its button's label. */
export const BACK_ICON = (
  <IconPlaceholder
    lucide="ChevronLeftIcon"
    tabler="IconChevronLeft"
    hugeicons="ArrowLeft01Icon"
    phosphor="CaretLeftIcon"
    remixicon="RiArrowLeftSLine"
    data-icon="inline-start"
    aria-hidden="true"
  />
)

// prettier-ignore
export const SORT_ICONS: Record<SortKey, ReactNode> = {
  budget:   <IconPlaceholder lucide="WalletIcon"           tabler="IconWallet"        hugeicons="Wallet01Icon"     phosphor="WalletIcon"               remixicon="RiWallet3Line"           aria-hidden="true" />,
  headroom: <IconPlaceholder lucide="TargetIcon"           tabler="IconTarget"        hugeicons="Target01Icon"     phosphor="TargetIcon"               remixicon="RiFocus3Line"            aria-hidden="true" />,
  cost:     <IconPlaceholder lucide="CircleDollarSignIcon" tabler="IconPremiumRights" hugeicons="DollarCircleIcon" phosphor="CurrencyCircleDollarIcon" remixicon="RiMoneyDollarCircleLine" aria-hidden="true" />,
}