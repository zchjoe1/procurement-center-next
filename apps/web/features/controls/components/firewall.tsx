"use client"

import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react"
import { arrayMove } from "@dnd-kit/sortable"
import { cn } from "cn"
import { toast } from "sonner"

import { TooltipProvider } from "@/components/ui/tooltip"
import { Detached, useDetachedState } from "@/hooks/use-detached-state"

import { ConfirmDialog, type PendingConfirm } from "./confirm-dialog"
import { EntrySheet, type EntrySheetState } from "./entry-sheet"
import {
  CURRENT_USER,
  EXPIRY_OPTIONS,
  LOG_FILENAME,
  PAYEE_LIST_CONFIG,
  payeeName,
  RULES_FILENAME,
  TICK_MS,
  TLS_VERSIONS,
  TRAFFIC,
  WAF_LEVELS,
  type ExpiryOption,
  type PayeeEntry,
  type PayeeId,
  type PayeeListId,
  type Rule,
  type RuleDraft,
  type RulePlacement,
  type TlsVersion,
  type WafLevel,
} from "./data"
import { PROTECTION_LABEL, type ProtectionKey } from "./firewall-engine"
import { downloadFile, plural, toCsv } from "./firewall-format"
import { publishHeaderControls } from "./header-controls"
import { EMPTY_LOG_VIEW, FirewallLog, type LogView } from "./firewall-log"
import {
  firewallReducer,
  INITIAL_STATE,
  nowOf,
  removedOf,
  survivorOf,
  type FirewallState,
} from "./firewall-store"
import { TOAST_ERROR_ICON, TOAST_SUCCESS_ICON } from "./icons"
import {
  entryMenuId,
  PayeeListsFrame,
  type PayeeListsHandle,
} from "./payee-lists-frame"
import { ProtectionsFrame } from "./protections-frame"
import { ruleMenuId } from "./rule-columns"
import { RuleSheet, type RuleSheetState } from "./rule-sheet"
import { RulesFrame } from "./rules-frame"
import { SimulatorDialog } from "./simulator-dialog"
import { TrafficFrame } from "./traffic-chart"

const UNDO_MS = 8000

/**
 * The first row is one grid whose cells stretch to the taller of the two: the
 * chart fills whatever height the safeguards give it. On a slow device the
 * browser paints before all of the row has arrived, so the chart drew at its
 * minimum, or with a column's first pills 78px tall, and then its columns
 * shrank and its axis dropped 44 to 61px as the rest landed (CLS 0.0015 at
 * 8x CPU, up to 0.0086 at 20x). The row sits those frames out and shows
 * once, whole, when its last node, the marker that ends it, is in the
 * document.
 */
const AWAIT_WHOLE = "[&:not(:has(>[data-row-end]))]:invisible"
/** The marker AWAIT_WHOLE waits for. Not rendered, so it takes no cell. */
const ROW_END = <span data-row-end hidden />

/**
 * The demo clock re-renders the console every 2.5 seconds. The chart's day
 * and the safeguards do not change with it, so the two sit a tick out
 * unless their own props moved: the chart alone is 336 cells.
 */
const Traffic = memo(TrafficFrame)
const Protections = memo(ProtectionsFrame)

export type EntryDraft = {
  list: PayeeListId
  payee: PayeeId
  note: string
  expiry: ExpiryOption
}

/** What an entry's form can change. The payee is the entry: another payee
 *  is another entry, added from the lists' own form. */
export type EntryPatch = Pick<PayeeEntry, "list" | "note" | "expiresAt">

/** Every write the sections can ask for; the entry owns state and toasts. */
export type FirewallActions = {
  newRule: (opener: HTMLElement | null, seed?: Partial<RuleDraft>) => void
  viewRule: (id: string, opener: HTMLElement | null) => void
  editRule: (id: string, opener: HTMLElement | null) => void
  createRule: (draft: RuleDraft, placement: RulePlacement) => void
  saveRule: (id: string, draft: RuleDraft) => void
  duplicateRule: (id: string) => void
  setRulesEnabled: (ids: string[], enabled: boolean) => void
  moveRule: (id: string, to: "top" | "bottom") => void
  reorderRule: (from: number, to: number) => void
  requestDeleteRules: (ids: string[], opener: HTMLElement | null) => void
  showMatches: (ruleId: string) => void
  /** Narrows the log to what a list entry decided; again clears it. */
  toggleEntryMatches: (entryId: string) => void
  exportRules: () => void
  addEntry: (draft: EntryDraft) => void
  viewEntry: (id: string, opener: HTMLElement | null) => void
  editEntry: (id: string, opener: HTMLElement | null) => void
  saveEntry: (id: string, patch: EntryPatch) => void
  /** Narrows the log to what an entry decided, from the entry's sheet. */
  showEntryMatches: (entryId: string) => void
  moveEntry: (id: string) => void
  setEntryExpiry: (id: string, expiry: ExpiryOption) => void
  requestRemoveEntry: (id: string, opener: HTMLElement | null) => void
  exportLog: (ids: string[]) => void
  setProtection: (key: ProtectionKey, on: boolean) => void
  setWafLevel: (level: WafLevel) => void
  setTls: (version: TlsVersion) => void
}

/** What sits over the console: written from handlers, read where drawn. */
type Overlays = {
  ruleSheet: RuleSheetState
  ruleSheetOpen: boolean
  entrySheet: EntrySheetState
  entrySheetOpen: boolean
  simulatorOpen: boolean
  pending: PendingConfirm | null
  confirmOpen: boolean
}

/** Scrolls a section into view, instantly under reduced motion. */
function reveal(element: HTMLElement | null, block: ScrollLogicalPosition) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  element?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block })
}

const expiryAt = (expiry: ExpiryOption, now: number) => {
  const ms = EXPIRY_OPTIONS.find((option) => option.value === expiry)?.ms
  return ms ? now + ms : null
}

export function Firewall() {
  const [state, dispatch] = useReducer(firewallReducer, INITIAL_STATE)
  // Handlers read the latest state here, so their identity never changes.
  const stateRef = useRef<FirewallState>(state)
  useLayoutEffect(() => {
    stateRef.current = state
  })

  const [following, setFollowing] = useState(true)
  const [logView, setLogView] = useState<LogView>(EMPTY_LOG_VIEW)
  const logRef = useRef<HTMLElement>(null)

  // The rule sheet, the entry sheet, the test dialog and the confirm. The
  // block kept these in useState here, so opening one rendered the console
  // and with it the rules, the log and the lists, to change nothing in
  // them. Detached, a write renders only the overlays
  // (hooks/use-detached-state.ts), as on the plan pages and Receivables. A
  // sheet keeps its payload while closing, so the exit keeps its copy.
  const overlays = useDetachedState<Overlays>({
    ruleSheet: { mode: "create", session: 0 },
    ruleSheetOpen: false,
    entrySheet: { mode: "view", entryId: null, session: 0 },
    entrySheetOpen: false,
    simulatorOpen: false,
    pending: null,
    confirmOpen: false,
  })
  const ruleOpenerRef = useRef<HTMLElement | null>(null)
  const entryOpenerRef = useRef<HTMLElement | null>(null)
  // The lists own their tab; an entry saved onto the other list takes the
  // tab with it, so the row it was opened from is still there on close.
  const listsRef = useRef<PayeeListsHandle>(null)
  const simulatorOpenerRef = useRef<HTMLElement | null>(null)

  // The demo clock: one sampled action per tick while the log follows.
  useEffect(() => {
    // Frozen demo guard: ?demo=frozen pins the demo, so no timer starts.
    if (document.documentElement.dataset.demo === "frozen") return
    if (!following) return
    const id = window.setInterval(() => dispatch({ type: "tick" }), TICK_MS)
    return () => window.clearInterval(id)
  }, [following])

  const actions = useMemo<FirewallActions>(() => {
    const ruleOf = (id: string) =>
      stateRef.current.rules.find((rule) => rule.id === id)

    const success = (title: string, description: string, undo?: () => void) =>
      toast.success(title, {
        description,
        icon: TOAST_SUCCESS_ICON,
        ...(undo
          ? { duration: UNDO_MS, action: { label: "Undo", onClick: undo } }
          : {}),
      })

    const replaceRules = (rules: Rule[]) =>
      dispatch({ type: "replaceRules", rules })

    const moved = (prior: string[], name: string, position: number) =>
      success("Rule moved", `${name} is now number ${position}`, () =>
        dispatch({ type: "reorderRules", ids: prior })
      )

    const addEntry = ({ list, payee, note, expiry }: EntryDraft) => {
      const current = stateRef.current
      const now = nowOf(current)
      const entry: PayeeEntry = {
        id: `pe-${String(current.nextEntryNo).padStart(2, "0")}`,
        list,
        payee,
        note: note.trim() || "Added from the console",
        addedBy: CURRENT_USER,
        addedAt: now,
        expiresAt: expiryAt(expiry, now),
      }
      dispatch({ type: "addEntry", entry })
      success(
        "Entry added",
        `${payeeName(payee)} on the ${PAYEE_LIST_CONFIG[list].label.toLowerCase()}`
      )
    }

    return {
      newRule: (opener, seed) => {
        ruleOpenerRef.current = opener
        overlays.set(({ ruleSheet }) => ({
          ruleSheet: { mode: "create", seed, session: ruleSheet.session + 1 },
          ruleSheetOpen: true,
        }))
      },
      viewRule: (id, opener) => {
        ruleOpenerRef.current = opener
        overlays.set(({ ruleSheet }) => ({
          ruleSheet: {
            mode: "view",
            ruleId: id,
            session: ruleSheet.session + 1,
          },
          ruleSheetOpen: true,
        }))
      },
      editRule: (id, opener) => {
        ruleOpenerRef.current = opener
        overlays.set(({ ruleSheet }) => ({
          ruleSheet: {
            mode: "edit",
            ruleId: id,
            session: ruleSheet.session + 1,
          },
          ruleSheetOpen: true,
        }))
      },
      createRule: (draft, placement) => {
        const current = stateRef.current
        const now = nowOf(current)
        const rule: Rule = {
          ...draft,
          id: `CTL-${current.nextRuleNo}`,
          hits24h: 0,
          lastHitAt: null,
          createdBy: CURRENT_USER,
          updatedBy: CURRENT_USER,
          updatedAt: now,
        }
        dispatch({ type: "createRule", rule, placement })
        success("Rule created", rule.name)
      },
      saveRule: (id, draft) => {
        const prior = ruleOf(id)
        if (!prior) {
          toast.error("Save failed", {
            description: "This rule was deleted while you edited it.",
            icon: TOAST_ERROR_ICON,
          })
          return
        }
        replaceRules([
          {
            ...prior,
            ...draft,
            updatedBy: CURRENT_USER,
            updatedAt: nowOf(stateRef.current),
          },
        ])
        success("Rule updated", draft.name, () => replaceRules([prior]))
      },
      duplicateRule: (id) => {
        const source = ruleOf(id)
        if (!source) return
        const current = stateRef.current
        const now = nowOf(current)
        // A copy starts disabled: two live rules with one match fight silently.
        const copy: Rule = {
          ...source,
          id: `CTL-${current.nextRuleNo}`,
          name: `${source.name} copy`,
          enabled: false,
          hits24h: 0,
          lastHitAt: null,
          createdBy: CURRENT_USER,
          updatedBy: CURRENT_USER,
          updatedAt: now,
        }
        dispatch({ type: "createRule", rule: copy, placement: "bottom" })
        const order = [...current.rules.map((rule) => rule.id), copy.id]
        const at = order.indexOf(source.id) + 1
        dispatch({
          type: "reorderRules",
          ids: arrayMove(order, order.length - 1, at),
        })
        success(
          "Rule duplicated",
          `${copy.name}, disabled until you turn it on`
        )
      },
      setRulesEnabled: (ids, enabled) => {
        const prior = stateRef.current.rules.filter(
          (rule) => ids.includes(rule.id) && rule.enabled !== enabled
        )
        if (prior.length === 0) return
        replaceRules(prior.map((rule) => ({ ...rule, enabled })))
        const verb = enabled ? "enabled" : "disabled"
        success(
          prior.length === 1 ? `Rule ${verb}` : `${prior.length} rules ${verb}`,
          prior.length === 1
            ? prior[0].name
            : prior.map((rule) => rule.name).join(", "),
          () => replaceRules(prior)
        )
      },
      moveRule: (id, to) => {
        const order = stateRef.current.rules.map((rule) => rule.id)
        const from = order.indexOf(id)
        const target = to === "top" ? 0 : order.length - 1
        if (from < 0 || from === target) return
        dispatch({ type: "reorderRules", ids: arrayMove(order, from, target) })
        moved(order, ruleOf(id)?.name ?? id, target + 1)
      },
      reorderRule: (from, to) => {
        const order = stateRef.current.rules.map((rule) => rule.id)
        if (from === to || !order[from] || !order[to]) return
        dispatch({ type: "reorderRules", ids: arrayMove(order, from, to) })
        moved(order, ruleOf(order[from])?.name ?? order[from], to + 1)
      },
      requestDeleteRules: (ids, opener) => {
        const order = stateRef.current.rules.map((rule) => rule.id)
        const rules = stateRef.current.rules.filter((rule) =>
          ids.includes(rule.id)
        )
        if (rules.length === 0) return
        const survivor = survivorOf(order, ids)
        overlays.set({
          pending: {
            kind: "deleteRules",
            ids: rules.map((rule) => rule.id),
            names: rules.map((rule) => rule.name),
            origin: opener,
            afterId: survivor ? ruleMenuId(survivor) : null,
          },
          confirmOpen: true,
        })
      },
      showMatches: (ruleId) => {
        setLogView({ ...EMPTY_LOG_VIEW, ruleId })
        overlays.set({ ruleSheetOpen: false })
        reveal(logRef.current, "start")
      },
      toggleEntryMatches: (entryId) => {
        setLogView((view) =>
          view.entryId === entryId
            ? { ...view, entryId: null }
            : { ...EMPTY_LOG_VIEW, entryId }
        )
        // Beside the lists the log is already in view; stacked, it is below.
        reveal(logRef.current, "nearest")
      },
      exportRules: () => {
        const rules = stateRef.current.rules.map((rule, index) => ({
          priority: index + 1,
          id: rule.id,
          name: rule.name,
          action: rule.action,
          enabled: rule.enabled,
          expression: rule.query,
          expires: rule.expiresAt
            ? new Date(rule.expiresAt).toISOString()
            : null,
        }))
        try {
          downloadFile(
            RULES_FILENAME,
            JSON.stringify(rules, null, 2),
            "application/json"
          )
          success(
            "Rules exported",
            `${plural(rules.length, "rule")} in ${RULES_FILENAME}`
          )
        } catch {
          toast.error("Export failed", {
            description: "This browser blocked the download.",
            icon: TOAST_ERROR_ICON,
          })
        }
      },
      addEntry,
      viewEntry: (id, opener) => {
        entryOpenerRef.current = opener
        overlays.set(({ entrySheet }) => ({
          entrySheet: {
            mode: "view",
            entryId: id,
            session: entrySheet.session + 1,
          },
          entrySheetOpen: true,
        }))
      },
      editEntry: (id, opener) => {
        entryOpenerRef.current = opener
        overlays.set(({ entrySheet }) => ({
          entrySheet: {
            mode: "edit",
            entryId: id,
            session: entrySheet.session + 1,
          },
          entrySheetOpen: true,
        }))
      },
      saveEntry: (id, patch) => {
        const prior = stateRef.current.entries.find((entry) => entry.id === id)
        if (!prior) {
          toast.error("Save failed", {
            description: "This entry was removed while you edited it.",
            icon: TOAST_ERROR_ICON,
          })
          return
        }
        const moved = patch.list !== prior.list
        const list = PAYEE_LIST_CONFIG[patch.list].label.toLowerCase()
        dispatch({ type: "replaceEntry", entry: { ...prior, ...patch } })
        if (moved) listsRef.current?.show(patch.list)
        success(
          "Entry updated",
          `${payeeName(prior.payee)} ${moved ? "moved to" : "on"} the ${list}`,
          () => {
            dispatch({ type: "replaceEntry", entry: prior })
            if (moved) listsRef.current?.show(prior.list)
          }
        )
      },
      showEntryMatches: (entryId) => {
        setLogView({ ...EMPTY_LOG_VIEW, entryId })
        overlays.set({ entrySheetOpen: false })
        reveal(logRef.current, "nearest")
      },
      moveEntry: (id) => {
        const prior = stateRef.current.entries.find((entry) => entry.id === id)
        if (!prior) return
        const list: PayeeListId =
          prior.list === "blocklist" ? "allowlist" : "blocklist"
        const order = stateRef.current.entries
          .filter((item) => item.list === prior.list)
          .map((item) => item.id)
        const survivor = survivorOf(order, [id])
        dispatch({ type: "replaceEntry", entry: { ...prior, list } })
        // The row leaves this tab with its menu; focus goes to its neighbour's.
        window.setTimeout(() => {
          if (document.activeElement !== document.body || !survivor) return
          document.getElementById(entryMenuId(survivor))?.focus()
        }, 0)
        success(
          "Entry moved",
          `${payeeName(prior.payee)} to the ${PAYEE_LIST_CONFIG[list].label.toLowerCase()}`,
          () => dispatch({ type: "replaceEntry", entry: prior })
        )
      },
      setEntryExpiry: (id, expiry) => {
        const prior = stateRef.current.entries.find((entry) => entry.id === id)
        if (!prior) return
        const expiresAt = expiryAt(expiry, nowOf(stateRef.current))
        const label = EXPIRY_OPTIONS.find((option) => option.value === expiry)
        dispatch({ type: "replaceEntry", entry: { ...prior, expiresAt } })
        success(
          "Entry updated",
          `${payeeName(prior.payee)} ${expiresAt === null ? "stays until removed" : `expires ${label?.label.toLowerCase()}`}`,
          () => dispatch({ type: "replaceEntry", entry: prior })
        )
      },
      requestRemoveEntry: (id, opener) => {
        const entry = stateRef.current.entries.find((item) => item.id === id)
        if (!entry) return
        const order = stateRef.current.entries
          .filter((item) => item.list === entry.list)
          .map((item) => item.id)
        const survivor = survivorOf(order, [id])
        overlays.set({
          pending: {
            kind: "removeEntry",
            id,
            payee: entry.payee,
            list: entry.list,
            origin: opener,
            afterId: survivor ? entryMenuId(survivor) : null,
          },
          confirmOpen: true,
        })
      },
      exportLog: (ids) => {
        const rows = stateRef.current.log
          .filter((entry) => ids.includes(entry.id))
          .map((entry) => [
            entry.id,
            new Date(entry.at).toISOString(),
            entry.verdict,
            entry.matched?.label ?? "",
            entry.ip,
            entry.country,
            String(entry.asn),
            entry.method,
            entry.path,
            entry.service,
            entry.payee ?? "",
            String(entry.rate),
            String(entry.status),
            entry.userAgent,
          ])
        const csv = toCsv(
          [
            "request_id",
            "time",
            "verdict",
            "matched_by",
            "ip",
            "country",
            "asn",
            "type",
            "action",
            "entity",
            "payee",
            "amount_usd",
            "status",
            "client",
          ],
          rows
        )
        try {
          downloadFile(LOG_FILENAME, csv, "text/csv;charset=utf-8")
          success(
            "Log exported",
            `${plural(rows.length, "event")} in ${LOG_FILENAME}`
          )
        } catch {
          toast.error("Export failed", {
            description: "This browser blocked the download.",
            icon: TOAST_ERROR_ICON,
          })
        }
      },
      setProtection: (key, on) => {
        // Holding every action asks first; every other switch has Undo.
        if (key === "attackMode" && on) {
          overlays.set({
            pending: { kind: "attackMode", origin: null, afterId: null },
            confirmOpen: true,
          })
          return
        }
        dispatch({ type: "setProtections", patch: { [key]: on } })
        success(
          `${PROTECTION_LABEL[key]} ${on ? "on" : "off"}`,
          on
            ? "Judging new actions from now on"
            : "New actions skip this layer",
          () => dispatch({ type: "setProtections", patch: { [key]: !on } })
        )
      },
      setWafLevel: (level) => {
        const prior = stateRef.current.protections.wafLevel
        if (level === prior) return
        dispatch({ type: "setProtections", patch: { wafLevel: level } })
        success(
          "Screening sensitivity updated",
          `${WAF_LEVELS.find((item) => item.value === level)?.label} sensitivity`,
          () => dispatch({ type: "setProtections", patch: { wafLevel: prior } })
        )
      },
      setTls: (version) => {
        const prior = stateRef.current.protections.tls
        if (version === prior) return
        dispatch({ type: "setProtections", patch: { tls: version } })
        success(
          "Minimum TLS updated",
          `${TLS_VERSIONS.find((item) => item.value === version)?.label} and newer`,
          () => dispatch({ type: "setProtections", patch: { tls: prior } })
        )
      },
    }
  }, [overlays])

  function confirmPending() {
    const { pending } = overlays.get()
    if (!pending) return
    overlays.set({ confirmOpen: false })
    const current = stateRef.current
    if (pending.kind === "deleteRules") {
      const removed = removedOf(current.rules, pending.ids)
      if (removed.length === 0) return
      dispatch({ type: "deleteRules", ids: pending.ids })
      overlays.set({ ruleSheetOpen: false })
      toast.success(
        removed.length === 1
          ? "Rule deleted"
          : `${removed.length} rules deleted`,
        {
          description: removed.map((item) => item.record.name).join(", "),
          icon: TOAST_SUCCESS_ICON,
          duration: UNDO_MS,
          action: {
            label: "Undo",
            onClick: () => dispatch({ type: "restoreRules", removed }),
          },
        }
      )
      return
    }
    if (pending.kind === "removeEntry") {
      const [removed] = removedOf(current.entries, [pending.id])
      if (!removed) return
      dispatch({ type: "removeEntry", id: pending.id })
      overlays.set({ entrySheetOpen: false })
      setLogView((view) =>
        view.entryId === pending.id ? { ...view, entryId: null } : view
      )
      toast.success("Entry removed", {
        description: `${payeeName(removed.record.payee)} left the ${PAYEE_LIST_CONFIG[removed.record.list].label.toLowerCase()}`,
        icon: TOAST_SUCCESS_ICON,
        duration: UNDO_MS,
        action: {
          label: "Undo",
          onClick: () => dispatch({ type: "restoreEntry", removed }),
        },
      })
      return
    }
    dispatch({ type: "setProtections", patch: { attackMode: true } })
    toast.success("Lockdown on", {
      description: "Every new action is held for approval",
      icon: TOAST_SUCCESS_ICON,
      duration: UNDO_MS,
      action: {
        label: "Undo",
        onClick: () =>
          dispatch({ type: "setProtections", patch: { attackMode: false } }),
      },
    })
  }

  // The header's two buttons sit in the app header (header-controls.ts);
  // the console hands them its openers.
  const openSimulator = useCallback(
    (opener: HTMLElement) => {
      simulatorOpenerRef.current = opener
      overlays.set({ simulatorOpen: true })
    },
    [overlays]
  )
  const openNewRule = useCallback(
    (opener: HTMLElement) => actions.newRule(opener),
    [actions]
  )
  useEffect(() => {
    publishHeaderControls({
      onTestRequest: openSimulator,
      onNewRule: openNewRule,
    })
  }, [openSimulator, openNewRule])
  useEffect(() => () => publishHeaderControls(null), [])

  const now = nowOf(state)

  return (
    <TooltipProvider>
      <div className="flex w-full flex-col bg-background">
        <div className="w-full">
          <div className="@container/firewall flex w-full flex-col gap-4">
            <div className={cn("grid gap-4 @4xl:grid-cols-3", AWAIT_WHOLE)}>
              <div className="min-w-0 @4xl:col-span-2">
                <Traffic buckets={TRAFFIC} />
              </div>
              <Protections
                protections={state.protections}
                onToggle={actions.setProtection}
                onWafLevel={actions.setWafLevel}
                onTls={actions.setTls}
              />
              {ROW_END}
            </div>

            <RulesFrame rules={state.rules} now={now} actions={actions} />

            <div className="grid gap-4 @4xl:grid-cols-3">
              <section
                ref={logRef}
                aria-label="Decision log"
                className="min-w-0 scroll-mt-4 @4xl:col-span-2"
              >
                <FirewallLog
                  log={state.log}
                  rules={state.rules}
                  entries={state.entries}
                  following={following}
                  onFollowingChange={setFollowing}
                  view={logView}
                  onViewChange={setLogView}
                  actions={actions}
                />
              </section>
              <PayeeListsFrame
                ref={listsRef}
                entries={state.entries}
                rules={state.rules}
                log={state.log}
                now={now}
                activeEntryId={logView.entryId}
                actions={actions}
              />
            </div>
          </div>
        </div>
      </div>

      <Detached state={overlays}>
        {({
          ruleSheet,
          ruleSheetOpen,
          entrySheet,
          entrySheetOpen,
          simulatorOpen,
          pending,
          confirmOpen,
        }) => {
          // The rule a view or a form is on; a new rule has none.
          const opened =
            ruleSheet.mode === "create"
              ? null
              : (state.rules.find((rule) => rule.id === ruleSheet.ruleId) ??
                null)
          const listed =
            state.entries.find((entry) => entry.id === entrySheet.entryId) ??
            null
          return (
            <>
              <RuleSheet
                sheet={ruleSheet}
                rule={opened}
                open={
                  ruleSheetOpen &&
                  (ruleSheet.mode === "create" || opened !== null)
                }
                onOpenChange={(open) => overlays.set({ ruleSheetOpen: open })}
                onSheetChange={(next) => overlays.set({ ruleSheet: next })}
                rules={state.rules}
                recent={state.recent}
                log={state.log}
                now={now}
                actions={actions}
                returnFocusRef={ruleOpenerRef}
              />
              <EntrySheet
                sheet={entrySheet}
                entry={listed}
                open={entrySheetOpen && listed !== null}
                onOpenChange={(open) => overlays.set({ entrySheetOpen: open })}
                onSheetChange={(next) => overlays.set({ entrySheet: next })}
                log={state.log}
                now={now}
                actions={actions}
                returnFocusRef={entryOpenerRef}
              />
              <SimulatorDialog
                open={simulatorOpen}
                onOpenChange={(open) => overlays.set({ simulatorOpen: open })}
                engine={state}
                actions={actions}
                returnFocusRef={simulatorOpenerRef}
              />
              <ConfirmDialog
                pending={pending}
                open={confirmOpen}
                onOpenChange={(open) => overlays.set({ confirmOpen: open })}
                onConfirm={confirmPending}
              />
            </>
          )
        }}
      </Detached>
    </TooltipProvider>
  )
}
