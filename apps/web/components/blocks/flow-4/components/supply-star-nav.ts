/**
 * Pure expansion rules for the read-only supply star map tree: which cards
 * open a deeper layer, how expanding/collapsing one card changes the set, and
 * where the static breadcrumb points.
 */

export type StarNodeKind = "root" | "cat" | "mat" | "sup" | "mat2"

export type StarNodeId = {
  kind: StarNodeKind
  cat?: string
  mat?: string
  sup?: string
  leaf?: string
}

/** The procurement analysis route that owns this view. */
export const STAR_MAP_SECTION_HREF = "/analysis/procurement"

/** Parse a tree node id; unknown shapes return null instead of guessing. */
export function parseStarNodeId(id: string): StarNodeId | null {
  if (id === "root") return { kind: "root" }
  const parts = id.split("|")
  if (parts[0] === "cat" && parts.length === 2) {
    return { kind: "cat", cat: parts[1] }
  }
  if (parts[0] === "mat" && parts.length === 3) {
    return { kind: "mat", cat: parts[1], mat: parts[2] }
  }
  if (parts[0] === "sup" && parts.length === 4) {
    return { kind: "sup", cat: parts[1], mat: parts[2], sup: parts[3] }
  }
  if (parts[0] === "mat2" && parts.length === 5) {
    return {
      kind: "mat2",
      cat: parts[1],
      mat: parts[2],
      sup: parts[3],
      leaf: parts[4],
    }
  }
  return null
}

/** Root, centre-less leaves and supply-material leaves never toggle. */
export function isExpandableId(id: string): boolean {
  const parsed = parseStarNodeId(id)
  return (
    parsed?.kind === "cat" || parsed?.kind === "mat" || parsed?.kind === "sup"
  )
}

function isDescendant(parent: StarNodeId, id: string): boolean {
  const child = parseStarNodeId(id)
  if (!child) return false
  if (parent.kind === "cat") {
    return (
      (child.kind === "mat" || child.kind === "sup" || child.kind === "mat2") &&
      child.cat === parent.cat
    )
  }
  if (parent.kind === "mat") {
    return (
      (child.kind === "sup" || child.kind === "mat2") &&
      child.cat === parent.cat &&
      child.mat === parent.mat
    )
  }
  if (parent.kind === "sup") {
    return (
      child.kind === "mat2" &&
      child.cat === parent.cat &&
      child.mat === parent.mat &&
      child.sup === parent.sup
    )
  }
  return false
}

/**
 * Toggle one card. Expanding adds only that card; collapsing removes it and
 * every expanded descendant so a later re-expand starts clean.
 */
export function toggleExpanded(
  expanded: ReadonlySet<string>,
  id: string
): Set<string> {
  const parsed = parseStarNodeId(id)
  if (!parsed || !isExpandableId(id)) {
    return expanded instanceof Set ? expanded : new Set(expanded)
  }
  if (!expanded.has(id)) {
    return new Set(expanded).add(id)
  }
  const parent = parsed
  const next = new Set(expanded)
  for (const key of expanded) {
    if (key === id || isDescendant(parent, key)) next.delete(key)
  }
  return next
}

/** Collapse every branch back to the opening root layout. */
export function clearExpanded(): Set<string> {
  return new Set()
}
