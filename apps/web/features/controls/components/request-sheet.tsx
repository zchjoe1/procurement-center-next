import { useMemo, useRef, type KeyboardEvent } from "react"
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert"
import { Badge } from "@/components/reui/badge"
import {
  CodeBlock,
  CodeBlockCopyButton,
  CodeBlockExpandButton,
  CodeBlockHeader,
  CodeBlockTitle,
} from "@/components/reui/code-block/code-block"
import {
  createFilterQuery,
  createFilterRule,
} from "@/components/reui/filters/filters-query"

import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import { CopyToken } from "./copy-token"
import {
  BOT_THRESHOLD,
  THREAT_LABEL,
  payeeName,
  VERDICT_CONFIG,
  type PayeeEntry,
  type PayeeId,
  type PayeeListId,
} from "./data"
import type { FirewallActions } from "./firewall"
import { networkOf, type LogEntry } from "./firewall-engine"
import { formatAmount, formatFull, RESPONSE_TEXT } from "./firewall-format"
import { UI_ICONS, VERDICT_ICONS } from "./icons"
import {
  CODE_DENSITY,
  FactGroup,
  LongValue,
  SHEET_FOOTER,
  SHEET_SHELL,
  StepButton,
  TAB_TRIGGER,
} from "./sheet-parts"
import { TraceList } from "./trace-list"
import {
  CountryFace,
  DotSeparator,
  ManagedListFace,
  ServiceFace,
  VerdictFace,
} from "./value-faces"

export type SheetTab = "details" | "trace" | "raw"

const SHEET_TABS: { value: SheetTab; label: string }[] = [
  { value: "details", label: "Details" },
  { value: "trace", label: "Trace" },
  { value: "raw", label: "Raw" },
]

const isSheetTab = (value: unknown): value is SheetTab =>
  SHEET_TABS.some((tab) => tab.value === value)

const ALERT_VARIANT = {
  blocked: "destructive",
  challenged: "warning",
  allowed: "success",
  logged: "info",
} as const

/** A condition a drafted rule opens with. */
const seed = (path: string, operator: string, value: unknown) =>
  createFilterRule({ id: `seed-${path}`, path: [path], operator, value })

/** The list a payee already sits on, so the footer never adds it twice. */
const listedOn = (
  entries: PayeeEntry[],
  payee: PayeeId | null,
  list: PayeeListId
) => entries.find((entry) => entry.list === list && entry.payee === payee)

function DetailsTab({ entry }: { entry: LogEntry }) {
  const decisive = entry.trace.find(
    (step) => step.outcome === "match" || step.outcome === "logged"
  )
  const verdict = VERDICT_CONFIG[entry.verdict].label

  return (
    <div className="flex flex-col gap-5">
      {entry.matched ? (
        <Alert variant={ALERT_VARIANT[entry.verdict]}>
          {VERDICT_ICONS[entry.verdict]}
          <AlertTitle>{`${verdict} by ${entry.matched.label}`}</AlertTitle>
          {decisive?.detail ? (
            <AlertDescription>{decisive.detail}</AlertDescription>
          ) : null}
        </Alert>
      ) : null}

      <FactGroup
        title="Source"
        facts={[
          {
            label: "IP address",
            value: (
              <CopyToken key={entry.id} value={entry.ip} label="IP address" />
            ),
          },
          { label: "Country", value: <CountryFace code={entry.country} /> },
          {
            label: "Network",
            value: (
              <span className="min-w-0 truncate">
                <span className="tabular-nums">{`AS${entry.asn}`}</span>{" "}
                {networkOf(entry.asn)}
              </span>
            ),
          },
          {
            label: "Trust score",
            value: (
              <span className="flex items-center gap-2 tabular-nums">
                {entry.botScore}
                <span className="text-muted-foreground">
                  {entry.botScore < BOT_THRESHOLD
                    ? "unrecognised session"
                    : "recognised or verified"}
                </span>
              </span>
            ),
          },
        ]}
      />

      <FactGroup
        title="Action"
        facts={[
          {
            label: "Action",
            value: <LongValue>{`${entry.method} ${entry.path}`}</LongValue>,
          },
          { label: "Entity", value: <ServiceFace service={entry.service} /> },
          {
            label: "Payee",
            value: entry.payee ? (
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate">{payeeName(entry.payee)}</span>
                <LongValue>{entry.payee}</LongValue>
              </span>
            ) : (
              <span className="text-muted-foreground">None</span>
            ),
          },
          {
            label: "Payee lists",
            value:
              entry.lists.length > 0 ? (
                <span className="flex min-w-0 flex-wrap gap-x-3 gap-y-1">
                  {entry.lists.map((list) => (
                    <ManagedListFace key={list} list={list} />
                  ))}
                </span>
              ) : (
                <span className="text-muted-foreground">None</span>
              ),
          },
          {
            label: "Amount",
            value: (
              <span className="tabular-nums">{formatAmount(entry.rate)}</span>
            ),
          },
          { label: "Client", value: <LongValue>{entry.userAgent}</LongValue> },
          {
            label: "Signals",
            value:
              entry.threats.length > 0 ? (
                <span className="flex flex-wrap gap-1.5">
                  {entry.threats.map((threat) => (
                    <Badge key={threat} variant="outline">
                      {THREAT_LABEL[threat]}
                    </Badge>
                  ))}
                </span>
              ) : (
                <span className="text-muted-foreground">None</span>
              ),
          },
          {
            label: "Response",
            value: (
              <span className="tabular-nums">
                {RESPONSE_TEXT[entry.status] ?? String(entry.status)}
              </span>
            ),
          },
          {
            label: "Time",
            value: <span className="tabular-nums">{formatFull(entry.at)}</span>,
          },
        ]}
      />
    </div>
  )
}

function RawTab({ entry }: { entry: LogEntry }) {
  const raw = useMemo(
    () =>
      JSON.stringify(
        {
          request_id: entry.id,
          time: new Date(entry.at).toISOString(),
          verdict: entry.verdict,
          matched: entry.matched,
          status: entry.status,
          source: {
            ip: entry.ip,
            country: entry.country,
            asn: entry.asn,
            trust_score: entry.botScore,
          },
          action: {
            type: entry.method,
            name: entry.path,
            entity: entry.service,
            payee: entry.payee,
            payee_lists: entry.lists,
            amount_usd: entry.rate,
            client: entry.userAgent,
            signals: entry.threats,
          },
        },
        null,
        2
      ),
    [entry]
  )
  const filename = `${entry.id}.json`

  return (
    <CodeBlock
      code={raw}
      language="json"
      foldable
      maxLines={24}
      className={CODE_DENSITY}
    >
      <CodeBlockHeader className="min-h-8 gap-2 px-2.5">
        <CodeBlockTitle className="truncate">{filename}</CodeBlockTitle>
        <CodeBlockCopyButton
          className="ms-auto"
          labels={{ copy: "Copy JSON", copied: "Copied" }}
        />
      </CodeBlockHeader>
      <CodeBlockExpandButton className="pt-6" />
    </CodeBlock>
  )
}

function RequestView({
  entry,
  index,
  total,
  onStep,
  entries,
  actions,
  tab,
  onTabChange,
  onClose,
}: {
  entry: LogEntry
  index: number
  total: number
  onStep: (direction: 1 | -1) => void
  entries: PayeeEntry[]
  actions: FirewallActions
  tab: SheetTab
  onTabChange: (tab: SheetTab) => void
  onClose: () => void
}) {
  const inLog = index >= 0
  const payee = entry.payee
  const blocked = listedOn(entries, payee, "blocklist")
  const allowed = listedOn(entries, payee, "allowlist")
  // A payee lives on one list: a listed one is moved from Payee Lists. An
  // action that pays no one has nobody to list.
  const listed = Boolean(blocked || allowed) || payee === null
  const pathOnly = entry.path.split("?")[0]

  return (
    <>
      <div className="flex shrink-0 flex-col gap-1 px-5 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <CopyToken key={entry.id} value={entry.id} label="ray ID" />
          <div className="flex shrink-0 items-center gap-1">
            <span className="text-xs text-muted-foreground tabular-nums">
              {inLog ? `${index + 1} of ${total}` : "Outside this view"}
            </span>
            <StepButton
              label="Newer event"
              shortcut="K"
              disabled={!inLog || index === 0}
              onClick={() => onStep(-1)}
            >
              {UI_ICONS.previous}
            </StepButton>
            <StepButton
              label="Older event"
              shortcut="J"
              disabled={!inLog || index >= total - 1}
              onClick={() => onStep(1)}
            >
              {UI_ICONS.next}
            </StepButton>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="-me-1 shrink-0"
              aria-label="Close"
              onClick={onClose}
            >
              {UI_ICONS.close}
            </Button>
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {/* The sheet's own title size, as the Dashboard's sheets have it. */}
          <SheetTitle className="min-w-0 truncate">
            {`${entry.method} ${pathOnly}`}
          </SheetTitle>
          <VerdictFace verdict={entry.verdict} level="heading" />
        </div>
        <SheetDescription>
          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="tabular-nums">{entry.ip}</span>
            <DotSeparator />
            <span>{entry.service}</span>
            <DotSeparator />
            <span className="tabular-nums">{formatFull(entry.at)}</span>
          </span>
        </SheetDescription>
      </div>

      {/* The Tabs root ships a gap of its own, which would open a seam
          between the rule under the triggers and the panel below it. */}
      <Tabs
        value={tab}
        onValueChange={(next) => {
          if (isSheetTab(next)) onTabChange(next)
        }}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <TabsList
          variant="line"
          className="h-auto w-full shrink-0 justify-start gap-5 border-b px-5 py-0 group-data-horizontal/tabs:h-auto"
        >
          {SHEET_TABS.map((item) => (
            <TabsTrigger
              key={item.value}
              value={item.value}
              className={TAB_TRIGGER}
            >
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {/* One scroll body for every panel, keyed so each event opens at the top. */}
        <div
          key={entry.id}
          className="no-scrollbar min-h-0 flex-1 scroll-fade-y scroll-py-10 overflow-y-auto"
        >
          <div className="flex flex-col gap-4 px-5 py-5">
            <TabsContent value="details">
              <DetailsTab entry={entry} />
            </TabsContent>
            <TabsContent value="trace">
              <div className="flex flex-col gap-4">
                <p className="text-sm text-muted-foreground">
                  Judged against the rules in force at{" "}
                  <span className="text-foreground tabular-nums">
                    {formatFull(entry.at)}
                  </span>
                  .
                </p>
                <TraceList trace={entry.trace} />
              </div>
            </TabsContent>
            <TabsContent value="raw">
              <RawTab entry={entry} />
            </TabsContent>
          </div>
        </div>
      </Tabs>

      <div className={SHEET_FOOTER}>
        <Button
          type="button"
          variant="outline"
          disabled={listed}
          onClick={() => {
            if (payee === null) return
            actions.addEntry({
              list: "blocklist",
              payee,
              note: `From request ${entry.id.slice(0, 8)}`,
              expiry: "24h",
            })
          }}
        >
          {UI_ICONS.ban}
          {blocked ? "On Blocklist" : "Block Payee"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={listed}
          onClick={() => {
            if (payee === null) return
            actions.addEntry({
              list: "allowlist",
              payee,
              note: `From request ${entry.id.slice(0, 8)}`,
              expiry: "24h",
            })
          }}
        >
          {UI_ICONS.allow}
          {allowed ? "On Trusted List" : "Trust Payee"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="ms-auto"
          onClick={() => {
            onClose()
            // A rule on who is paid where the action pays someone; on where
            // it came from otherwise.
            actions.newRule(null, {
              name: `Block ${payee ? payeeName(payee) : entry.ip}`,
              description: `Drafted from request ${entry.id.slice(0, 8)}`,
              action: "block",
              query: createFilterQuery([
                payee
                  ? seed("payee", "is_any_of", [payee])
                  : seed("ip", "in_range", entry.ip),
                seed("path", "starts_with", pathOnly),
              ]),
            })
          }}
        >
          {UI_ICONS.plus}
          Create Rule
        </Button>
      </div>
    </>
  )
}

export function RequestSheet({
  entry,
  open,
  onOpenChange,
  index,
  total,
  onStep,
  tab,
  onTabChange,
  returnTarget,
  entries,
  actions,
}: {
  entry: LogEntry | null
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Position in the narrowed log; -1 when the view excludes it. */
  index: number
  total: number
  onStep: (direction: 1 | -1) => void
  /** Lifted so a grid cell can open the sheet on the tab it previews. */
  tab: SheetTab
  onTabChange: (tab: SheetTab) => void
  /** The control focus goes back to on close: the cell that opened it. */
  returnTarget: () => HTMLElement | null
  entries: PayeeEntry[]
  actions: FirewallActions
}) {
  const popupRef = useRef<HTMLDivElement>(null)

  // J and K step like a mail client; typing in a field or a held modifier wins.
  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (!entry || index < 0) return
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const target = event.target
    if (
      target instanceof HTMLElement &&
      target.closest("input, textarea, [contenteditable='true']")
    )
      return
    const key = event.key.toLowerCase()
    if (key === "j" && index < total - 1) {
      event.preventDefault()
      onStep(1)
    } else if (key === "k" && index > 0) {
      event.preventDefault()
      onStep(-1)
    }
  }

  // The panel mounts CLOSED and keeps its event while closing: a first render
  // with `open` already true kills the enter transition.
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        ref={popupRef}
        side="right"
        showCloseButton={false}
        // Focus the panel itself: a first control would pop its tooltip.
        initialFocus={popupRef}
        finalFocus={() => returnTarget() ?? true}
        onKeyDown={handleKeys}
        className={SHEET_SHELL}
      >
        {entry ? (
          <RequestView
            entry={entry}
            index={index}
            total={total}
            onStep={onStep}
            entries={entries}
            actions={actions}
            tab={tab}
            onTabChange={onTabChange}
            onClose={() => onOpenChange(false)}
          />
        ) : (
          <SheetTitle className="sr-only">Action</SheetTitle>
        )}
      </SheetContent>
    </Sheet>
  )
}
