import { type ReactNode } from "react"

import { N8n } from "@/components/ui/svgs/n8n"
import { Paypal } from "@/components/ui/svgs/paypal"
import { Stripe } from "@/components/ui/svgs/stripe"
import {
  type Category,
  type ResourceType,
  type ServiceId,
  type Source,
} from "./data"
import {
  CircleCheckIcon,
  AlertCircleIcon,
  SearchIcon,
  XIcon,
  ListFilterIcon,
  FunnelXIcon,
  Settings2Icon,
  BookmarkIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  SaveIcon,
  RotateCcwIcon,
  Trash2Icon,
  DownloadIcon,
  FileSpreadsheetIcon,
  FileJson2Icon,
  MoreHorizontalIcon,
  EyeIcon,
  CopyIcon,
  CheckIcon,
  HashIcon,
  ListChecksIcon,
  UserIcon,
  HistoryIcon,
  LinkIcon,
  ShieldAlertIcon,
  CircleXIcon,
  SearchXIcon,
  FileTextIcon,
  ActivityIcon,
  LockIcon,
  BanknoteIcon,
  NotebookPenIcon,
  KeyRoundIcon,
  ShieldCheckIcon,
  ReceiptTextIcon,
  SendIcon,
  BookOpenIcon,
  LandmarkIcon,
  CalendarDaysIcon,
  UserRoundCogIcon,
  CreditCardIcon,
  SlidersHorizontalIcon,
  CalendarClockIcon,
  MonitorIcon,
  SmartphoneIcon,
  FileUpIcon,
  CodeIcon,
  SquareCodeIcon,
  TagIcon,
  PackageIcon,
  BoxesIcon,
  LayersIcon,
  RouteIcon,
  GlobeIcon,
  PlusIcon,
  PencilIcon,
} from "lucide-react"

/** The toast state glyphs, one per typed method, so every toast reads alike. */
export const TOAST_SUCCESS_ICON = (
  <CircleCheckIcon className="size-4 text-success" aria-hidden="true" />
)

export const TOAST_ERROR_ICON = (
  <AlertCircleIcon className="size-4 text-destructive" aria-hidden="true" />
)

/** Unsized: the owning Button, menu item, addon, EmptyMedia or Alert sizes them. */
// prettier-ignore
export const UI_ICONS = {
  search:          <SearchIcon aria-hidden="true" />,
  close:           <XIcon aria-hidden="true" />,
  filter:          <ListFilterIcon aria-hidden="true" />,
  filterClear:     <FunnelXIcon aria-hidden="true" />,
  settings:        <Settings2Icon aria-hidden="true" />,
  bookmark:        <BookmarkIcon aria-hidden="true" />,
  chevronDown:     <ChevronDownIcon aria-hidden="true" />,
  chevronLeft:     <ChevronLeftIcon aria-hidden="true" />,
  chevronRight:    <ChevronRightIcon aria-hidden="true" />,
  chevronUp:       <ChevronUpIcon aria-hidden="true" />,
  save:            <SaveIcon aria-hidden="true" />,
  reset:           <RotateCcwIcon aria-hidden="true" />,
  trash:           <Trash2Icon aria-hidden="true" />,
  download:        <DownloadIcon aria-hidden="true" />,
  fileSpreadsheet: <FileSpreadsheetIcon aria-hidden="true" />,
  fileJson:        <FileJson2Icon aria-hidden="true" />,
  more:            <MoreHorizontalIcon aria-hidden="true" />,
  view:            <EyeIcon aria-hidden="true" />,
  copy:            <CopyIcon aria-hidden="true" />,
  check:           <CheckIcon aria-hidden="true" />,
  hash:            <HashIcon aria-hidden="true" />,
  review:          <ListChecksIcon aria-hidden="true" />,
  user:            <UserIcon aria-hidden="true" />,
  history:         <HistoryIcon aria-hidden="true" />,
  link:            <LinkIcon aria-hidden="true" />,
  shieldAlert:     <ShieldAlertIcon aria-hidden="true" />,
  circleX:         <CircleXIcon aria-hidden="true" />,
  searchX:         <SearchXIcon aria-hidden="true" />,
  fileText:        <FileTextIcon aria-hidden="true" />,
  activity:        <ActivityIcon aria-hidden="true" />,
  circleCheck:     <CircleCheckIcon aria-hidden="true" />,
  plus:            <PlusIcon aria-hidden="true" />,
  edit:            <PencilIcon aria-hidden="true" />,
}

/** A bare glyph beside text-xs copy. */
export const LOCK_GLYPH = <LockIcon className="size-4" aria-hidden="true" />

// prettier-ignore
export const CATEGORY_ICONS: Record<Category, ReactNode> = {
  invoice: <ReceiptTextIcon className="size-4" aria-hidden="true" />,
  payment: <BanknoteIcon className="size-4" aria-hidden="true" />,
  journal: <NotebookPenIcon className="size-4" aria-hidden="true" />,
  banking: <KeyRoundIcon className="size-4" aria-hidden="true" />,
  access:  <ShieldCheckIcon className="size-4" aria-hidden="true" />,
}

// prettier-ignore
export const RESOURCE_ICONS: Record<ResourceType, ReactNode> = {
  invoice:    <ReceiptTextIcon className="size-4" aria-hidden="true" />,
  run:        <SendIcon className="size-4" aria-hidden="true" />,
  gl:         <BookOpenIcon className="size-4" aria-hidden="true" />,
  account:    <LandmarkIcon className="size-4" aria-hidden="true" />,
  period:     <CalendarDaysIcon className="size-4" aria-hidden="true" />,
  credential: <KeyRoundIcon className="size-4" aria-hidden="true" />,
  role:       <UserRoundCogIcon className="size-4" aria-hidden="true" />,
  card:       <CreditCardIcon className="size-4" aria-hidden="true" />,
  rule:       <SlidersHorizontalIcon className="size-4" aria-hidden="true" />,
  schedule:   <CalendarClockIcon className="size-4" aria-hidden="true" />,
}

// prettier-ignore
export const SOURCE_ICONS: Record<Source, ReactNode> = {
  web:    <MonitorIcon className="size-4" aria-hidden="true" />,
  mobile: <SmartphoneIcon className="size-4" aria-hidden="true" />,
  import: <FileUpIcon className="size-4" aria-hidden="true" />,
  api:    <CodeIcon className="size-4" aria-hidden="true" />,
  stripe: <Stripe className="size-4" aria-hidden="true" />,
}

/** Frameless brand marks at one optical size; n8n's wide mark runs wider. */
// prettier-ignore
export const SERVICE_ACTOR_ICONS: Record<ServiceId, ReactNode> = {
  n8n:    <N8n className="w-5" aria-hidden="true" />,
  paypal: <Paypal className="size-4" aria-hidden="true" />,
  stripe: <Stripe className="size-4" aria-hidden="true" />,
  supplier: <span className="bg-muted size-4 rounded-sm" aria-hidden="true" />,
}

// prettier-ignore
export const FIELD_ICONS = {
  actor:        <UserIcon className="size-4" aria-hidden="true" />,
  action:       <SquareCodeIcon className="size-4" aria-hidden="true" />,
  category:     <TagIcon className="size-4" aria-hidden="true" />,
  resource:     <PackageIcon className="size-4" aria-hidden="true" />,
  resourceType: <BoxesIcon className="size-4" aria-hidden="true" />,
  environment:  <LayersIcon className="size-4" aria-hidden="true" />,
  source:       <RouteIcon className="size-4" aria-hidden="true" />,
  outcome:      <ActivityIcon className="size-4" aria-hidden="true" />,
  ip:           <GlobeIcon className="size-4" aria-hidden="true" />,
  review:       <ListChecksIcon className="size-4" aria-hidden="true" />,
}
