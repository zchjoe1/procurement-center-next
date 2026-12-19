import * as Icons from "lucide-react"

/**
 * Registry blocks ship a multi-library IconPlaceholder that imports from a
 * `/(create)` route this project does not have. Accept every icon-library prop
 * the template passes but resolve the lucide name only: names arrive as
 * `InfoIcon` while lucide exports `Info`.
 */
type PlaceholderProps = {
  lucide: string
  className?: string
  [key: string]: unknown
}

export function IconPlaceholder({
  lucide,
  className,
  ...rest
}: PlaceholderProps) {
  const base = lucide.endsWith("Icon") ? lucide.slice(0, -4) : lucide
  const Cmp = (
    Icons as unknown as Record<string, React.ComponentType<Record<string, unknown>>>
  )[base]
  if (!Cmp) return <span className={className} aria-hidden="true" />
  return <Cmp className={className} aria-hidden="true" {...rest} />
}
