/** "71.9%": one decimal on every surface, since a margin moves in tenths. */
export function formatPercent(share: number) {
  return `${(share * 100).toFixed(1)}%`
}

/** "46%": a share of the whole, where tenths would be noise. */
export function formatShare(share: number) {
  return `${Math.round(share * 100)}%`
}

export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`
}
