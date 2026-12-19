import { type ReactNode } from "react"
import { type MarkId, type WorkstreamId } from "./data"
import {
  XIcon,
  MoreHorizontalIcon,
  EyeIcon,
  PencilIcon,
  Trash2Icon,
  SearchIcon,
  SearchXIcon,
  FunnelXIcon,
  PlusIcon,
  TriangleAlertIcon,
  RefreshCwIcon,
  TrendingUp,
  WalletIcon,
  DownloadIcon,
  BadgeCheckIcon,
  ClockIcon,
  KeyRoundIcon,
  ReceiptTextIcon,
  ChevronRightIcon,
  CalendarIcon,
  CheckIcon,
  PauseIcon,
  AlignJustifyIcon,
  Rows3Icon,
  Columns3Icon,
  UsersIcon,
  PackageIcon,
  CircleDollarSignIcon,
  TruckIcon,
  ArrowUpFromLineIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  LightbulbIcon,
  LayoutGridIcon,
  CodeIcon,
  PlugZapIcon,
  DatabaseIcon,
  RocketIcon,
  SparklesIcon,
  StoreIcon,
  BookOpenIcon,
  MapPinIcon,
  FileTextIcon,
  LeafIcon,
  ZapIcon,
  TargetIcon,
  ListChecksIcon,
  GlobeIcon,
  MonitorIcon,
  BlocksIcon,
  ClipboardListIcon,
  PaletteIcon,
  ShoppingCartIcon,
  ScanSearchIcon,
  ShieldCheckIcon,
  NetworkIcon,
  BoxesIcon,
  PercentIcon,
  TagIcon,
  ShoppingBagIcon,
  RouteIcon,
  ActivityIcon,
  HeartPulseIcon,
  CircleCheckIcon,
} from "lucide-react"

// One place for the block's glyphs; owners (Button, menu items, IconTile) size them.

/** A labelled button that drops to its icon on a phone stays a square there. */
export const ICON_ON_PHONE = "max-sm:aspect-square max-sm:px-0"

// prettier-ignore
export const UI_ICONS = {
  close:       <XIcon aria-hidden="true" />,
  more:        <MoreHorizontalIcon aria-hidden="true" />,
  view:        <EyeIcon aria-hidden="true" />,
  edit:        <PencilIcon aria-hidden="true" />,
  trash:       <Trash2Icon aria-hidden="true" />,
  search:      <SearchIcon aria-hidden="true" />,
  searchEmpty: <SearchXIcon aria-hidden="true" />,
  clearFilter: <FunnelXIcon aria-hidden="true" />,
  plus:        <PlusIcon aria-hidden="true" />,
  warning:     <TriangleAlertIcon aria-hidden="true" />,
  retry:       <RefreshCwIcon aria-hidden="true" />,
  forecast:    <TrendingUp aria-hidden="true" />,
  reserve:     <WalletIcon aria-hidden="true" />,
  export:      <DownloadIcon aria-hidden="true" />,
  final:       <BadgeCheckIcon aria-hidden="true" />,
  hours:       <ClockIcon aria-hidden="true" />,
  license:     <KeyRoundIcon aria-hidden="true" />,
  invoice:     <ReceiptTextIcon aria-hidden="true" />,
  chevron:     <ChevronRightIcon aria-hidden="true" />,
  calendar:    <CalendarIcon aria-hidden="true" />,
  check:       <CheckIcon aria-hidden="true" />,
  hold:        <PauseIcon aria-hidden="true" />,
  compact:     <AlignJustifyIcon aria-hidden="true" />,
  comfortable: <Rows3Icon aria-hidden="true" />,
  columns:     <Columns3Icon aria-hidden="true" />,
  team:        <UsersIcon aria-hidden="true" />,
}

/** Each workstream's glyph, on its group row. */
// prettier-ignore
/** The summary cards' glyphs and the delta arrows under their figures. */
// prettier-ignore
export const KPI_ICONS = {
  budget: <PackageIcon aria-hidden="true" />,
  actual: <CircleDollarSignIcon aria-hidden="true" />,
  intake: <TruckIcon aria-hidden="true" />,
  outbound: <ArrowUpFromLineIcon aria-hidden="true" />,
  up:     <ArrowUpIcon aria-hidden="true" />,
  down:   <ArrowDownIcon aria-hidden="true" />,
}

export const WORKSTREAM_ICONS: Record<WorkstreamId, ReactNode> = {
  discovery: <LightbulbIcon aria-hidden="true" />,
  design: <LayoutGridIcon aria-hidden="true" />,
  build: <CodeIcon aria-hidden="true" />,
  integrations: <PlugZapIcon aria-hidden="true" />,
  migration: <DatabaseIcon aria-hidden="true" />,
  launch: <RocketIcon aria-hidden="true" />,
}

/** Each vendor's own glyph, one per company, none a line's. */
// prettier-ignore
export const MARK_ICONS: Record<MarkId, ReactNode> = {
  sparkles: <SparklesIcon aria-hidden="true" />,
  store:    <StoreIcon aria-hidden="true" />,
  book:     <BookOpenIcon aria-hidden="true" />,
  pin:      <MapPinIcon aria-hidden="true" />,
  file:     <FileTextIcon aria-hidden="true" />,
  leaf:     <LeafIcon aria-hidden="true" />,
  zap:      <ZapIcon aria-hidden="true" />,
}

/** Each seeded line's own glyph, by its work; a later line shows its vendor's. */
// prettier-ignore
export const LINE_ICONS: Partial<Record<string, ReactNode>> = {
  "L-101": <TargetIcon aria-hidden="true" />,
  "L-102": <ListChecksIcon aria-hidden="true" />,
  "L-103": <GlobeIcon aria-hidden="true" />,
  "L-104": <MonitorIcon aria-hidden="true" />,
  "L-105": <BlocksIcon aria-hidden="true" />,
  "L-106": <ClipboardListIcon aria-hidden="true" />,
  "L-107": <PaletteIcon aria-hidden="true" />,
  "L-108": <ShoppingCartIcon aria-hidden="true" />,
  "L-109": <KeyRoundIcon aria-hidden="true" />,
  "L-110": <ScanSearchIcon aria-hidden="true" />,
  "L-111": <ShieldCheckIcon aria-hidden="true" />,
  "L-112": <NetworkIcon aria-hidden="true" />,
  "L-113": <BoxesIcon aria-hidden="true" />,
  "L-114": <PercentIcon aria-hidden="true" />,
  "L-115": <TagIcon aria-hidden="true" />,
  "L-117": <ShoppingBagIcon aria-hidden="true" />,
  "L-118": <RouteIcon aria-hidden="true" />,
  "L-120": <ActivityIcon aria-hidden="true" />,
  "L-122": <HeartPulseIcon aria-hidden="true" />,
}

/** The toast state glyph, one per typed method, so every toast reads alike. */
export const TOAST_SUCCESS_ICON = (
  <CircleCheckIcon className="size-4 text-success" aria-hidden="true" />
)
