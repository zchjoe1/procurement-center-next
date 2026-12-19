import type { CSSProperties } from "react"
import { cn } from "cn"

import type { SectionId } from "./data"

type P3 = [number, number, number]
type Tone = "top" | "left" | "right" | "dark" | "line"

interface Shape {
  points: [number, number][]
  tone: Tone
  closed: boolean
}

const COS = Math.cos(Math.PI / 6)

/** +x runs down to the right, +y down to the left, +z straight up. */
const project = ([x, y, z]: P3): [number, number] => [
  (x - y) * COS,
  (x + y) * 0.5 - z,
]

const face = (points: P3[], tone: Tone): Shape => ({
  points: points.map(project),
  tone,
  closed: true,
})

const line = (points: P3[]): Shape => ({
  points: points.map(project),
  tone: "line",
  closed: false,
})

/** A solid box: only its three faces that turn toward the viewer. */
function box(
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number
) {
  const [x1, y1, z1] = [x + dx, y + dy, z + dz]
  return [
    face(
      [
        [x, y1, z],
        [x1, y1, z],
        [x1, y1, z1],
        [x, y1, z1],
      ],
      "left"
    ),
    face(
      [
        [x1, y, z],
        [x1, y1, z],
        [x1, y1, z1],
        [x1, y, z1],
      ],
      "right"
    ),
    face(
      [
        [x, y, z1],
        [x1, y, z1],
        [x1, y1, z1],
        [x, y1, z1],
      ],
      "top"
    ),
  ]
}

const arc = (
  at: (angle: number) => P3,
  from: number,
  to: number,
  steps = 24
): P3[] =>
  Array.from({ length: steps + 1 }, (_, index) =>
    at(from + ((to - from) * index) / steps)
  )

const RAD = Math.PI / 180

/** A flat disc lying on the ground plane at height z. */
const groundDisc =
  (cx: number, cy: number, z: number, r: number) =>
  (angle: number): P3 => [cx + r * Math.cos(angle), cy + r * Math.sin(angle), z]

/** A coin or a drum: the side band toward the viewer, then the lid. */
function cylinder(cx: number, cy: number, z: number, r: number, h: number) {
  const base = groundDisc(cx, cy, z, r)
  const lid = groundDisc(cx, cy, z + h, r)
  return [
    face(
      [...arc(base, -45 * RAD, 135 * RAD), ...arc(lid, 135 * RAD, -45 * RAD)],
      "left"
    ),
    face(arc(lid, 0, 2 * Math.PI, 36), "top"),
  ]
}

/** A wheel standing on the face that looks down to the left. */
function wheel(cx: number, y: number, cz: number, r: number) {
  const rim =
    (radius: number) =>
    (angle: number): P3 => [
      cx + radius * Math.cos(angle),
      y,
      cz + radius * Math.sin(angle),
    ]
  return [
    face(arc(rim(r), 0, 2 * Math.PI, 32), "dark"),
    face(arc(rim(r * 0.42), 0, 2 * Math.PI, 20), "top"),
  ]
}

// ── The five marks: one or two solids each, a single detail line ──

const coins = (): Shape[] =>
  [0, 1, 2].flatMap((level) => cylinder(0, 0, level * 2, 7, 2))

const cartons = (): Shape[] => [
  ...box(0, 0, 0, 13, 10, 9),
  // The tape seam over the lid.
  line([
    [0, 5, 9],
    [13, 5, 9],
  ]),
]

const truck = (): Shape[] => [
  ...box(0, 0, 2, 14, 8, 9),
  ...box(14, 0, 2, 6, 8, 6),
  ...wheel(4, 8, 2, 2.2),
  ...wheel(16.5, 8, 2, 2.2),
]

const billboard = (): Shape[] => [
  ...box(4, 3.5, 0, 1, 1, 9),
  ...box(12, 3.5, 0, 1, 1, 9),
  ...box(0, 3, 9, 17, 2, 10),
  // The ad: one ridge line.
  line([
    [2, 5, 11],
    [6.5, 5, 16],
    [9.5, 5, 13.5],
    [13, 5, 17],
    [15.5, 5, 11],
  ]),
]

const building = (): Shape[] => [
  ...box(0, 0, 0, 12, 10, 15),
  ...box(12, 2, 0, 7, 8, 7),
]

interface Mark {
  viewBox: string
  paths: { d: string; tone: Tone }[]
}

function build(shapes: Shape[]): Mark {
  const xs = shapes.flatMap((shape) => shape.points.map(([x]) => x))
  const ys = shapes.flatMap((shape) => shape.points.map(([, y]) => y))
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)]
  const [minY, maxY] = [Math.min(...ys), Math.max(...ys)]
  // A square box, so every mark sits on the same footprint.
  const size = Math.max(maxX - minX, maxY - minY) + 2
  const left = (minX + maxX) / 2 - size / 2
  const top = (minY + maxY) / 2 - size / 2
  return {
    viewBox: `${left.toFixed(2)} ${top.toFixed(2)} ${size.toFixed(2)} ${size.toFixed(2)}`,
    paths: shapes.map((shape) => ({
      tone: shape.tone,
      d:
        shape.points
          .map(
            ([x, y], index) =>
              `${index === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`
          )
          .join(" ") + (shape.closed ? " Z" : ""),
    })),
  }
}

const MARKS: Record<SectionId, Mark> = {
  revenue: build(coins()),
  cogs: build(cartons()),
  fulfilment: build(truck()),
  marketing: build(billboard()),
  opex: build(building()),
}

/** Each face a step of the ink over the surface, so lines never show
 *  through a solid in front of them. */
const FILL: Record<Tone, string> = {
  top: "color-mix(in oklab, currentColor 5%, var(--iso-surface))",
  left: "color-mix(in oklab, currentColor 12%, var(--iso-surface))",
  right: "color-mix(in oklab, currentColor 22%, var(--iso-surface))",
  dark: "color-mix(in oklab, currentColor 34%, var(--iso-surface))",
  line: "none",
}

/** The grid surface; a host on another fill passes its own. */
const GRID_SURFACE =
  "var(--data-grid-surface,var(--data-grid-card-surface,var(--background)))"

export function IsoMark({
  section,
  surface = GRID_SURFACE,
  className,
}: {
  section: SectionId
  /** The fill the mark sits on, as a CSS colour. */
  surface?: string
  className?: string
}) {
  const mark = MARKS[section]
  return (
    <svg
      viewBox={mark.viewBox}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("block shrink-0", className)}
      style={{ "--iso-surface": surface } as CSSProperties}
    >
      {mark.paths.map((path, index) => (
        <path
          key={index}
          d={path.d}
          strokeWidth={0.5}
          vectorEffect="non-scaling-stroke"
          style={{ fill: FILL[path.tone] }}
        />
      ))}
    </svg>
  )
}
