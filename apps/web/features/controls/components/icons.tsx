import { type ReactNode } from "react"
import {
  type PayeeListId,
  type LoggedVerdict,
  type ManagedListId,
  type RuleAction,
  type ServiceId,
} from "./data"
import {
  CircleCheckIcon,
  AlertCircleIcon,
  PlusIcon,
  SearchIcon,
  SearchXIcon,
  XIcon,
  CopyIcon,
  CheckIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
  ArrowUpIcon,
  ArrowDownIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  EyeIcon,
  PauseIcon,
  PlayIcon,
  FlaskConicalIcon,
  ShieldCheckIcon,
  ShieldAlertIcon,
  BanIcon,
  FunnelXIcon,
  FileJson2Icon,
  FileSpreadsheetIcon,
  ListFilterIcon,
  TimerIcon,
  ActivityIcon,
  HourglassIcon,
  Settings2Icon,
  FingerprintIcon,
  LockIcon,
  SirenIcon,
  GlobeIcon,
  ScaleIcon,
  HandCoinsIcon,
  BanknoteIcon,
  Building2Icon,
  NetworkIcon,
  ListIcon,
  HashIcon,
  TagIcon,
  ZapIcon,
  MonitorIcon,
  CircleDashedIcon,
  CircleMinusIcon,
  PauseCircleIcon,
} from "lucide-react"

/** The toast state glyphs, one per typed method, so every toast reads alike. */
export const TOAST_SUCCESS_ICON = (
  <CircleCheckIcon className="size-4 text-success" aria-hidden="true" />
)

export const TOAST_ERROR_ICON = (
  <AlertCircleIcon className="size-4 text-destructive" aria-hidden="true" />
)

/** Chrome glyphs, unsized: the owning Button, item or tile sizes them. */
// prettier-ignore
export const UI_ICONS = {
  plus:        <PlusIcon aria-hidden="true" />,
  search:      <SearchIcon aria-hidden="true" />,
  searchX:     <SearchXIcon aria-hidden="true" />,
  close:       <XIcon aria-hidden="true" />,
  copy:        <CopyIcon aria-hidden="true" />,
  check:       <CheckIcon aria-hidden="true" />,
  more:        <MoreHorizontalIcon aria-hidden="true" />,
  edit:        <PencilIcon aria-hidden="true" />,
  trash:       <Trash2Icon aria-hidden="true" />,
  arrowUp:     <ArrowUpIcon aria-hidden="true" />,
  arrowDown:   <ArrowDownIcon aria-hidden="true" />,
  previous:    <ChevronUpIcon aria-hidden="true" />,
  next:        <ChevronDownIcon aria-hidden="true" />,
  view:        <EyeIcon aria-hidden="true" />,
  pause:       <PauseIcon aria-hidden="true" />,
  play:        <PlayIcon aria-hidden="true" />,
  flask:       <FlaskConicalIcon aria-hidden="true" />,
  shield:      <ShieldCheckIcon aria-hidden="true" />,
  shieldAlert: <ShieldAlertIcon aria-hidden="true" />,
  ban:         <BanIcon aria-hidden="true" />,
  allow:       <CircleCheckIcon aria-hidden="true" />,
  filterClear: <FunnelXIcon aria-hidden="true" />,
  json:        <FileJson2Icon aria-hidden="true" />,
  csv:         <FileSpreadsheetIcon aria-hidden="true" />,
  rules:       <ListFilterIcon aria-hidden="true" />,
  timer:       <TimerIcon aria-hidden="true" />,
  activity:    <ActivityIcon aria-hidden="true" />,
}

// prettier-ignore
export const ACTION_ICONS: Record<RuleAction, ReactNode> = {
  block:     <BanIcon aria-hidden="true" />,
  challenge: <HourglassIcon aria-hidden="true" />,
  allow:     <CircleCheckIcon aria-hidden="true" />,
  log:       <EyeIcon aria-hidden="true" />,
}

/** A verdict wears the glyph of the action that produced it. */
export const VERDICT_ICONS: Record<LoggedVerdict, ReactNode> = {
  blocked: ACTION_ICONS.block,
  challenged: ACTION_ICONS.challenge,
  allowed: ACTION_ICONS.allow,
  logged: ACTION_ICONS.log,
}

// prettier-ignore
export const PROTECTION_ICONS = {
  waf:        <ShieldCheckIcon aria-hidden="true" />,
  wafLevel:   <Settings2Icon aria-hidden="true" />,
  bots:       <FingerprintIcon aria-hidden="true" />,
  rateLimit:  <BanknoteIcon aria-hidden="true" />,
  tls:        <LockIcon aria-hidden="true" />,
  attackMode: <SirenIcon aria-hidden="true" />,
}

// prettier-ignore
export const LIST_ICONS: Record<PayeeListId | ManagedListId, ReactNode> = {
  blocklist: <BanIcon aria-hidden="true" />,
  allowlist: <CircleCheckIcon aria-hidden="true" />,
  sanctions: <ScaleIcon aria-hidden="true" />,
  reported:  <ShieldAlertIcon aria-hidden="true" />,
  highrisk:  <GlobeIcon aria-hidden="true" />,
}

// prettier-ignore
export const SERVICE_ICONS: Record<ServiceId, ReactNode> = {
  "US Inc":  <Building2Icon aria-hidden="true" />,
  "UK Ltd":  <Building2Icon aria-hidden="true" />,
  "DE GmbH": <Building2Icon aria-hidden="true" />,
}

/** Condition fields in the rule builder, sized for the filter menus. */
// prettier-ignore
export const FIELD_ICONS = {
  ip:        <NetworkIcon className="size-4" aria-hidden="true" />,
  payee:     <HandCoinsIcon className="size-4" aria-hidden="true" />,
  list:      <ListIcon className="size-4" aria-hidden="true" />,
  country:   <GlobeIcon className="size-4" aria-hidden="true" />,
  asn:       <HashIcon className="size-4" aria-hidden="true" />,
  method:    <TagIcon className="size-4" aria-hidden="true" />,
  path:      <ZapIcon className="size-4" aria-hidden="true" />,
  service:   <Building2Icon className="size-4" aria-hidden="true" />,
  userAgent: <MonitorIcon className="size-4" aria-hidden="true" />,
  botScore:  <FingerprintIcon className="size-4" aria-hidden="true" />,
  rate:      <BanknoteIcon className="size-4" aria-hidden="true" />,
}

/** Trace glyphs at the row's text height; the trace row sets the tone. */
// prettier-ignore
export const TRACE_GLYPHS = {
  noMatch:  <CircleDashedIcon className="size-4" aria-hidden="true" />,
  skipped:  <CircleMinusIcon className="size-4" aria-hidden="true" />,
  disabled: <PauseCircleIcon className="size-4" aria-hidden="true" />,
}
