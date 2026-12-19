import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react"

/** Focus ring and help cursor for a trigger whose job is to reveal detail. */
export const HOVER_TARGET =
  "focus-visible:outline-ring/50 cursor-help outline-offset-2 focus-visible:outline-2"

/** The card's quiet label and value rows. */
export function CardRows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="flex flex-col gap-1.5 text-xs">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-center justify-between gap-3">
          <dt className="shrink-0 text-muted-foreground">{label}</dt>
          <dd className="flex min-w-0 justify-end text-right tabular-nums">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Reading pace for slide-to-read text, and its bounds. */
const READ_PX_PER_S = 60
const READ_MS = { min: 1500, max: 9000 }

/** One clipped line that slides by its overflow at reading pace while its
 *  `group/read` trigger is hovered or focused (app-shell-21's thread titles). */
export function SlideToRead({ text }: { text: string }) {
  const viewportRef = useRef<HTMLSpanElement>(null)
  const [overflow, setOverflow] = useState(0)

  // Columns resize and filters reflow the grid, so remeasure on resize.
  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const measure = () =>
      setOverflow(Math.max(0, viewport.scrollWidth - viewport.clientWidth))
    measure()
    const resizeObserver = new ResizeObserver(measure)
    resizeObserver.observe(viewport)
    return () => resizeObserver.disconnect()
  }, [text])

  const duration = Math.min(
    READ_MS.max,
    Math.max(READ_MS.min, (overflow / READ_PX_PER_S) * 1000)
  )
  return (
    <span
      ref={viewportRef}
      data-overflowing={overflow > 1 || undefined}
      style={{ "--read-ms": `${Math.round(duration)}ms` } as CSSProperties}
      className="@container block min-w-0 flex-1 overflow-hidden data-overflowing:[mask-image:linear-gradient(to_right,#000_calc(100%-1.5rem),transparent)] group-hover/read:data-overflowing:[mask-image:linear-gradient(to_right,transparent,#000_1.5rem,#000_calc(100%-1.5rem),transparent)] group-focus-visible/read:data-overflowing:[mask-image:linear-gradient(to_right,transparent,#000_1.5rem,#000_calc(100%-1.5rem),transparent)]"
    >
      <span className="inline-block max-w-none whitespace-nowrap transition-transform duration-150 ease-linear group-hover/read:[transform:translateX(min(0px,calc(100cqw_-_100%)))] group-hover/read:delay-300 group-hover/read:duration-(--read-ms) group-focus-visible/read:[transform:translateX(min(0px,calc(100cqw_-_100%)))] group-focus-visible/read:delay-300 group-focus-visible/read:duration-(--read-ms) motion-reduce:transform-none motion-reduce:transition-none">
        {text}
      </span>
    </span>
  )
}
