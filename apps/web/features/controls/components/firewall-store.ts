import {
  LOG_LIMIT,
  RECENT_LIMIT,
  REFERENCE_MS,
  SEED_ENTRIES,
  SEED_PROTECTIONS,
  SEED_REQUEST_COUNT,
  SEED_RULES,
  type PayeeEntry,
  type PayeeListId,
  type Protections,
  type Rule,
  type RulePlacement,
} from "./data"
import {
  judge,
  ruleIdsOf,
  sampleRequest,
  seedTraffic,
  toLogEntry,
  type FirewallRequest,
  type LogEntry,
} from "./firewall-engine"

export type FirewallState = {
  /** Milliseconds past REFERENCE_MS; moves only with the live log. */
  clock: number
  seq: number
  rules: Rule[]
  entries: PayeeEntry[]
  protections: Protections
  recent: FirewallRequest[]
  log: LogEntry[]
  nextRuleNo: number
  nextEntryNo: number
}

/** A removed record and the neighbour it sat after, so Undo lands in place. */
type Removed<T> = { record: T; after: string | null; index: number }

type FirewallAction =
  | { type: "tick" }
  | { type: "createRule"; rule: Rule; placement: RulePlacement }
  | { type: "replaceRules"; rules: Rule[] }
  | { type: "deleteRules"; ids: string[] }
  | { type: "restoreRules"; removed: Removed<Rule>[] }
  | { type: "reorderRules"; ids: string[] }
  | { type: "addEntry"; entry: PayeeEntry }
  | { type: "replaceEntry"; entry: PayeeEntry }
  | { type: "removeEntry"; id: string }
  | { type: "restoreEntry"; removed: Removed<PayeeEntry> }
  | { type: "setProtections"; patch: Partial<Protections> }

const seeded = seedTraffic({
  rules: SEED_RULES,
  entries: SEED_ENTRIES,
  protections: SEED_PROTECTIONS,
})

export const INITIAL_STATE: FirewallState = {
  clock: 0,
  seq: SEED_REQUEST_COUNT,
  rules: SEED_RULES,
  entries: SEED_ENTRIES,
  protections: SEED_PROTECTIONS,
  recent: seeded.recent,
  log: seeded.log,
  nextRuleNo: 1013,
  nextEntryNo: SEED_ENTRIES.length + 1,
}

export const nowOf = (state: Pick<FirewallState, "clock">) =>
  REFERENCE_MS + state.clock

/** Records leave with their neighbour, so a restore can find its place. */
export function removedOf<T extends { id: string }>(
  list: T[],
  ids: string[]
): Removed<T>[] {
  return list.flatMap((record, index) =>
    ids.includes(record.id)
      ? [{ record, index, after: index > 0 ? list[index - 1].id : null }]
      : []
  )
}

function reinsert<T extends { id: string }>(list: T[], removed: Removed<T>[]) {
  const next = list.filter(
    (record) => !removed.some((item) => item.record.id === record.id)
  )
  for (const item of [...removed].sort((a, b) => a.index - b.index)) {
    const anchor = item.after
      ? next.findIndex((record) => record.id === item.after)
      : -1
    const at =
      item.after === null
        ? 0
        : anchor >= 0
          ? anchor + 1
          : Math.min(item.index, next.length)
    next.splice(at, 0, item.record)
  }
  return next
}

function tick(state: FirewallState): FirewallState {
  const request = sampleRequest(state.seq)
  const judgement = judge(request, state)
  const met = ruleIdsOf(judgement)
  const entry = toLogEntry(request, judgement)
  return {
    ...state,
    seq: state.seq + 1,
    clock: request.at - REFERENCE_MS,
    recent: [request, ...state.recent].slice(0, RECENT_LIMIT),
    log: entry ? [entry, ...state.log].slice(0, LOG_LIMIT) : state.log,
    rules:
      met.length === 0
        ? state.rules
        : state.rules.map((rule) =>
            met.includes(rule.id)
              ? { ...rule, hits24h: rule.hits24h + 1, lastHitAt: request.at }
              : rule
          ),
  }
}

export function firewallReducer(
  state: FirewallState,
  action: FirewallAction
): FirewallState {
  switch (action.type) {
    case "tick":
      return tick(state)
    case "createRule":
      return {
        ...state,
        nextRuleNo: state.nextRuleNo + 1,
        rules:
          action.placement === "top"
            ? [action.rule, ...state.rules]
            : [...state.rules, action.rule],
      }
    case "replaceRules":
      return {
        ...state,
        rules: state.rules.map(
          (rule) => action.rules.find((next) => next.id === rule.id) ?? rule
        ),
      }
    case "deleteRules":
      return {
        ...state,
        rules: state.rules.filter((rule) => !action.ids.includes(rule.id)),
      }
    case "restoreRules":
      return { ...state, rules: reinsert(state.rules, action.removed) }
    case "reorderRules": {
      // Rules created since the order was captured keep their place at the end.
      const ordered = action.ids.flatMap((id) => {
        const rule = state.rules.find((item) => item.id === id)
        return rule ? [rule] : []
      })
      const rest = state.rules.filter((rule) => !action.ids.includes(rule.id))
      return { ...state, rules: [...ordered, ...rest] }
    }
    case "addEntry":
      return {
        ...state,
        nextEntryNo: state.nextEntryNo + 1,
        entries: [action.entry, ...state.entries],
      }
    case "replaceEntry":
      return {
        ...state,
        entries: state.entries.map((entry) =>
          entry.id === action.entry.id ? action.entry : entry
        ),
      }
    case "removeEntry":
      return {
        ...state,
        entries: state.entries.filter((entry) => entry.id !== action.id),
      }
    case "restoreEntry":
      return { ...state, entries: reinsert(state.entries, [action.removed]) }
    case "setProtections":
      return {
        ...state,
        protections: { ...state.protections, ...action.patch },
      }
  }
}

/** The record focus lands on after a delete: the next survivor in the
 *  visible order, else the previous one, else none. */
export function survivorOf(order: string[], removed: string[]) {
  const first = order.findIndex((id) => removed.includes(id))
  const survives = (id: string) => !removed.includes(id)
  return (
    order.slice(first + 1).find(survives) ??
    order.slice(0, Math.max(first, 0)).reverse().find(survives) ??
    null
  )
}

export const entriesOf = (entries: PayeeEntry[], list: PayeeListId) =>
  entries.filter((entry) => entry.list === list)
