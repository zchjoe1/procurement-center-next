import {
  ACCRUED,
  AS_OF,
  dueBy,
  figuresOf,
  ledgerOf,
  MONTHS,
  monthStart,
  OPEN_MONTH,
  OPENING_POSTED,
  totalsOf,
  yearOf,
  type BarKey,
  type Figures,
  type Ledger,
} from "./data"

export type FeedEvent =
  | { type: "entry"; line: BarKey; account: string; amount: number }
  /** The rest of the year reprojected; `change` moves the FY outlook. */
  | { type: "reforecast"; change: number }
  | { type: "close"; month: number; label?: string }

/** The books after an event, when it posted, and whether it lands in a
 *  batch run with the one before it. */
export type Snapshot = {
  ledger: Ledger
  at: number
  batched: boolean
  event: FeedEvent | null
}

/** How long a manual sync takes to land, in ms, and how much it pulls. */
export const SYNC_MS = 600
export const SYNC_STEP = 4

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const EVEN: Figures = { revenue: 1, expenses: 1 }

// prettier-ignore
// 科目名沿用 block 的 revenue/expenses 两个槽位：前者=原材料，后者=产品。
// 这些字符串会直接显示在底部的「最新」流水条里，所以写的是真实物料名。
const ACCOUNTS = {
  revenue: ["盘条 H08A", "铝矾土", "萤石", "金属铬"],
  expenses: ["焊丝成品", "焊条成品", "药芯焊丝"],
} as const satisfies Record<BarKey, readonly string[]>
const BATCH = { revenue: "原材料入库", expenses: "成品出库" } as const
const REVERSAL = { revenue: "退料回库", expenses: "成品退回" } as const

/** Mulberry32: a small seeded generator, the same sequence on every load. */
export function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Each line runs up to 3% either side of plan on its own slow cycle, so
 *  the month's margin dips under the target now and then. */
function swing(line: BarKey, at: number) {
  const [period, phase] = line === "revenue" ? [1.9, 0.6] : [2.7, 2.4]
  return (
    1 + 0.03 * Math.sin((2 * Math.PI * (at - AS_OF)) / (period * DAY) + phase)
  )
}

const outlookOf = (ledger: Ledger) =>
  totalsOf(yearOf(ledger).map((month) => month.total)).margin

function postYear(): Snapshot[] {
  const random = seeded(36)
  const between = (min: number, max: number) => min + random() * (max - min)
  let open = OPEN_MONTH
  let posted = OPENING_POSTED
  let closed: Figures[] = []
  let bias = MONTHS.map(() => EVEN)
  let at = AS_OF
  let batch = { left: 0, line: "revenue" as BarKey }
  let last: BarKey = "expenses"
  let untilReforecast = 28

  const span = () => monthStart(open + 1) - monthStart(open)
  const share = () => (at - monthStart(open)) / span()
  // What a line posts in the eight hours between two of its entries.
  const typical = (line: BarKey) =>
    ((MONTHS[open][line] * (1 - ACCRUED)) / span()) * 8 * 60 * MINUTE
  const snapshot = (batched: boolean, event: FeedEvent | null): Snapshot => ({
    ledger: ledgerOf(open, posted, share(), closed, bias),
    at,
    batched,
    event,
  })
  const snapshots = [snapshot(false, null)]

  for (;;) {
    untilReforecast -= 1
    if (untilReforecast <= 0 && batch.left === 0) {
      const before = outlookOf(snapshots[snapshots.length - 1].ledger)
      bias = bias.map((factor, month) =>
        month > open
          ? { revenue: between(0.96, 1.03), expenses: between(0.97, 1.04) }
          : factor
      )
      untilReforecast = 22 + Math.floor(random() * 14)
      const next = snapshot(false, null)
      next.event = {
        type: "reforecast",
        change: outlookOf(next.ledger) - before,
      }
      snapshots.push(next)
      continue
    }
    const batched = batch.left > 0
    const gap = (batched ? between(2, 6) : between(150, 330)) * MINUTE
    const end = monthStart(open + 1)
    if (at + gap >= end) {
      // The feed stops at year end, about ten minutes in.
      if (open === MONTHS.length - 1) break
      // The month closes on what posted; the next opens on its accruals.
      closed = [...closed, posted]
      open += 1
      at = end
      posted = figuresOf((key) => MONTHS[open][key] * ACCRUED * swing(key, at))
      batch = { ...batch, left: 0 }
      snapshots.push(snapshot(false, { type: "close", month: open - 1 }))
      continue
    }
    at += gap
    let line: BarKey
    let account: string
    let amount: number
    const roll = batched ? 1 : random()
    if (batched || roll < 0.06) {
      // A batch run: this and the next two to five post together.
      line = batched ? batch.line : random() < 0.6 ? "revenue" : "expenses"
      batch = {
        line,
        left: batched ? batch.left - 1 : 2 + Math.floor(random() * 4),
      }
      account = BATCH[line]
      amount = typical(line) * between(0.35, 0.6)
    } else if (roll < 0.1) {
      line = random() < 0.6 ? "revenue" : "expenses"
      account = REVERSAL[line]
      amount = -typical(line) * between(0.1, 0.35)
    } else {
      // Lines mostly take turns, so neither runs far ahead of the other.
      const turn: BarKey = last === "revenue" ? "expenses" : "revenue"
      line = random() < 0.72 ? turn : last
      account = ACCOUNTS[line][Math.floor(random() * ACCOUNTS[line].length)]
      // Behind what is due by now, an entry runs larger; ahead, smaller. So
      // the month tracks its plan and never drifts.
      const due = MONTHS[open][line] * dueBy(share()) * swing(line, at)
      const lag = (due - posted[line]) / typical(line)
      const lean = Math.min(2, Math.max(0.3, 1 + 0.4 * lag))
      // Mostly small, sometimes medium, now and then a large posting.
      const tier = random()
      const size =
        tier < 0.68
          ? between(0.4, 0.9)
          : tier < 0.95
            ? between(1, 1.7)
            : between(2.4, 3.2)
      amount = typical(line) * size * lean
    }
    amount = Math.round(amount * 10) / 10
    last = line
    posted = { ...posted, [line]: posted[line] + amount }
    snapshots.push(snapshot(batched, { type: "entry", line, account, amount }))
  }
  return snapshots
}

/** The last postings before the feed opened, already in `OPENING_POSTED`,
 *  newest first. */
export const OPENING_ENTRIES: FeedEvent[] = [
  { type: "entry", line: "revenue", account: "盘条 H08A", amount: 24.6 },
  { type: "entry", line: "expenses", account: "焊丝成品", amount: 8.3 },
  { type: "entry", line: "revenue", account: "铝矾土", amount: 12.9 },
]

export const SNAPSHOTS = postYear()

/** The scheduler's seed: one seeded run of gaps per session. */
export const GAP_SEED = 3606

/** The wait before the next posting, drawn fresh: 120 to 450ms in a batch,
 *  a 3 to 6s lull one time in twelve, else a Poisson gap (mean 1.4s, 0.25-5s). */
export function gapBefore(next: Snapshot, random: () => number) {
  if (next.batched) return 120 + random() * 330
  if (random() < 1 / 12) return 3000 + random() * 3000
  const gap = -Math.log(1 - random()) * 1400
  return Math.min(5000, Math.max(250, gap))
}
export const LAST_EVENT = SNAPSHOTS.length - 1
