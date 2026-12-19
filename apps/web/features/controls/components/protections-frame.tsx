import { Fragment, type ReactNode } from "react"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"

import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "@/components/ui/item"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"

import {
  BOT_THRESHOLD,
  RATE_LIMIT,
  TLS_VERSIONS,
  WAF_LEVELS,
  type Protections,
  type TlsVersion,
  type WafLevel,
} from "./data"
import { type ProtectionKey } from "./firewall-engine"
import { formatMoney } from "./firewall-format"
import { PROTECTION_ICONS } from "./icons"

/** Confirm dialogs hand focus back to the switch through this id. */
export const protectionSwitchId = (key: ProtectionKey) =>
  `devops-4-protection-${key}`

type Row = {
  key: string
  icon: ReactNode
  title: string
  description: string
  control: ReactNode
}

function SettingSelect<T extends string>({
  id,
  label,
  value,
  items,
  disabled = false,
  onChange,
}: {
  id: string
  label: string
  value: T
  items: { value: T; label: string }[]
  disabled?: boolean
  onChange: (value: T) => void
}) {
  return (
    <Select
      value={value}
      items={items}
      disabled={disabled}
      onValueChange={(next) => {
        const option = items.find((item) => item.value === next)
        if (option) onChange(option.value)
      }}
    >
      <SelectTrigger id={id} size="sm" aria-label={label} className="w-28">
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        align="start"
        alignItemWithTrigger={false}
        className="min-w-(--anchor-width)!"
      >
        <SelectGroup>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

export function ProtectionsFrame({
  protections,
  onToggle,
  onWafLevel,
  onTls,
}: {
  protections: Protections
  onToggle: (key: ProtectionKey, on: boolean) => void
  onWafLevel: (level: WafLevel) => void
  onTls: (version: TlsVersion) => void
}) {
  const toggle = (key: ProtectionKey, title: string) => (
    <Switch
      id={protectionSwitchId(key)}
      checked={protections[key]}
      aria-label={title}
      onCheckedChange={(checked) => onToggle(key, checked)}
    />
  )
  const wafLevel =
    WAF_LEVELS.find((level) => level.value === protections.wafLevel)?.label ??
    ""

  const rows: Row[] = [
    {
      key: "waf",
      icon: PROTECTION_ICONS.waf,
      title: "Anomaly Screening",
      description: protections.waf
        ? `Core fraud patterns, ${wafLevel.toLowerCase()} sensitivity`
        : "Duplicate payments pass through",
      control: toggle("waf", "Anomaly screening"),
    },
    {
      key: "wafLevel",
      icon: PROTECTION_ICONS.wafLevel,
      title: "Screening Sensitivity",
      description: "Trades coverage for false hits",
      control: (
        <SettingSelect
          id="devops-4-waf-level"
          label="Screening sensitivity"
          value={protections.wafLevel}
          items={WAF_LEVELS}
          disabled={!protections.waf}
          onChange={onWafLevel}
        />
      ),
    },
    {
      key: "bots",
      icon: PROTECTION_ICONS.bots,
      title: "Session Trust",
      description: `Hold sessions that score under ${BOT_THRESHOLD}`,
      control: toggle("bots", "Session trust"),
    },
    {
      key: "rateLimit",
      icon: PROTECTION_ICONS.rateLimit,
      title: "Amount Limit",
      description: `Over ${formatMoney(RATE_LIMIT)} in one action`,
      control: toggle("rateLimit", "Amount limit"),
    },
    {
      key: "tls",
      icon: PROTECTION_ICONS.tls,
      title: "Minimum TLS",
      description: "Older clients fail the handshake",
      control: (
        <SettingSelect
          id="devops-4-tls"
          label="Minimum TLS version"
          value={protections.tls}
          items={TLS_VERSIONS}
          onChange={onTls}
        />
      ),
    },
    {
      key: "attackMode",
      icon: PROTECTION_ICONS.attackMode,
      title: "Lockdown",
      description: "Hold every action until turned off",
      control: toggle("attackMode", "Lockdown"),
    },
  ]

  const active = [
    protections.waf,
    protections.bots,
    protections.rateLimit,
  ].filter(Boolean).length

  return (
    <Frame dense spacing="default" className="h-full w-full">
      <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-px">
          <FrameTitle>Safeguards</FrameTitle>
          <FrameDescription className="text-xs tabular-nums">
            {`${active} of 3 managed layers on`}
          </FrameDescription>
        </div>
      </FrameHeader>

      <FramePanel className="p-0">
        <ItemGroup className="gap-0 has-data-[size=sm]:gap-0">
          {rows.map((row, index) => (
            <Fragment key={row.key}>
              {index > 0 ? <ItemSeparator className="my-0" /> : null}
              <Item size="sm" className="px-(--frame-panel-px)">
                <ItemMedia>
                  {/* The Dashboard's raised tile, at its 32px (the
                      developer's request, 2026-11-17, after the tinted one
                      the day before); the block draws a plain outlined one.
                      No tone of its own: a safeguard's state is its switch. */}
                  <IconTile variant="elevated" size="sm" aria-hidden="true">
                    {row.icon}
                  </IconTile>
                </ItemMedia>
                <ItemContent className="min-w-0 gap-0.5">
                  <ItemTitle>{row.title}</ItemTitle>
                  <ItemDescription className="truncate text-xs">
                    {row.description}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>{row.control}</ItemActions>
              </Item>
            </Fragment>
          ))}
        </ItemGroup>
      </FramePanel>
    </Frame>
  )
}
