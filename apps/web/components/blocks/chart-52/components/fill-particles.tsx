import type { CSSProperties } from "react"
import {
  Curve,
  usePlotArea,
  useXAxisScale,
  useYAxisScale,
  ZIndexLayer,
} from "recharts"

import type { CurveKey } from "./data"
import { curveTypeOf } from "./plot-math"
import type { PlotRow } from "./series-views"

// CSS keyframes, so React never re-renders per frame. A particle rests unseen
// at 0% and 100%, where reduced motion and a frozen demo leave it.
export const PARTICLE_CSS = `
@keyframes leads-particle-fall {
  0% { transform: translateY(0); opacity: 0; }
  20%, 75% { opacity: var(--leads-particle-peak); }
  100% { transform: translateY(var(--leads-particle-fall)); opacity: 0; }
}
.leads-particle {
  opacity: 0;
  animation: leads-particle-fall var(--leads-particle-duration) linear var(--leads-particle-delay) infinite;
}
@media (prefers-reduced-motion: reduce) {
  .leads-particle { animation: none; }
}
html[data-demo="frozen"] .leads-particle { animation: none; }
`

// x, start y, fall (plot shares), radius, period, delay (s, detuned), peak.
// prettier-ignore
const PARTICLES = [
  [0.05, 0.30, 0.55, 1.6,  9.7,  -2.1, 0.45],
  [0.12, 0.18, 0.62, 1.2, 12.3,  -7.4, 0.35],
  [0.19, 0.36, 0.50, 2.0, 10.9,  -4.6, 0.40],
  [0.27, 0.24, 0.60, 1.4, 13.7,  -0.8, 0.35],
  [0.34, 0.40, 0.48, 1.8,  8.9,  -5.9, 0.45],
  [0.42, 0.20, 0.66, 1.3, 11.6,  -9.2, 0.35],
  [0.49, 0.33, 0.56, 1.7, 14.4,  -3.3, 0.40],
  [0.57, 0.26, 0.58, 1.2,  9.4,  -6.7, 0.35],
  [0.64, 0.38, 0.50, 1.9, 12.8,  -1.5, 0.45],
  [0.71, 0.16, 0.68, 1.4, 10.3,  -8.1, 0.35],
  [0.78, 0.30, 0.56, 1.6, 15.1,  -4.0, 0.40],
  [0.85, 0.22, 0.62, 1.3, 11.1, -10.6, 0.35],
  [0.91, 0.34, 0.52, 1.8, 13.3,  -2.8, 0.45],
  [0.96, 0.26, 0.58, 1.2,  9.9,  -6.1, 0.35],
] as const

/** Dots drifting down inside the focal area, clipped to the fill's curve. */
export function FillParticles({
  id,
  rows,
  curve,
}: {
  id: string
  rows: PlotRow[]
  curve: CurveKey
}) {
  const xScale = useXAxisScale()
  const yScale = useYAxisScale()
  const plot = usePlotArea()
  if (!xScale || !yScale || !plot) return null
  const points = rows.map((row) => ({
    x: xScale(row.label) ?? 0,
    y: yScale(row.current) ?? 0,
  }))

  return (
    // Above the fill, below every line and dot.
    <ZIndexLayer zIndex={150}>
      <clipPath id={`${id}-particles`}>
        <Curve
          // A new curve remounts, so the clip morphs along with the fill.
          key={curve}
          type={curveTypeOf(curve)}
          points={points}
          baseLine={plot.y + plot.height}
          layout="horizontal"
          data-series="clip"
        />
      </clipPath>
      <g
        aria-hidden="true"
        data-particles=""
        clipPath={`url(#${id}-particles)`}
        className="pointer-events-none transition-opacity duration-300 group-data-[fill=off]/plot:opacity-0"
      >
        {PARTICLES.map(([x, y, fall, radius, period, delay, peak], index) => (
          <circle
            key={index}
            cx={plot.x + x * plot.width}
            cy={plot.y + y * plot.height}
            r={radius}
            fill="var(--color-current)"
            className="leads-particle"
            style={
              {
                "--leads-particle-fall": `${fall * plot.height}px`,
                "--leads-particle-duration": `${period}s`,
                "--leads-particle-delay": `${delay}s`,
                "--leads-particle-peak": peak,
              } as CSSProperties
            }
          />
        ))}
      </g>
    </ZIndexLayer>
  )
}