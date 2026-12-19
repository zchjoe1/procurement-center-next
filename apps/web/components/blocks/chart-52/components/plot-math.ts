/**
 * Plot math: the trend lines fitted to a series, round value ticks, and a
 * straight curve drawn in cubic segments so a curve switch can morph.
 */
import type { CurveKey } from "./data"

/** Least-squares line through the values, one fitted value per point. */
export function linearFit(values: number[]) {
  const count = values.length
  const meanX = (count - 1) / 2
  const meanY = values.reduce((sum, value) => sum + value, 0) / count
  let spread = 0
  let covariance = 0
  values.forEach((value, index) => {
    spread += (index - meanX) ** 2
    covariance += (index - meanX) * (value - meanY)
  })
  const slope = spread === 0 ? 0 : covariance / spread
  return {
    slope,
    values: values.map((_, index) => meanY + slope * (index - meanX)),
  }
}

/** Centered three-point average; the end points average their one neighbor. */
export function centeredAverage(values: number[]) {
  return values.map((_, index) => {
    const window = values.slice(Math.max(0, index - 1), index + 2)
    return window.reduce((sum, value) => sum + value, 0) / window.length
  })
}

/** Round ticks from zero with room above the peak, four steps tall. */
export function valueTicks(peak: number) {
  const rough = (peak * 1.1) / 4
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const factor = [1, 2, 2.5, 5, 10].find(
    (candidate) => candidate * magnitude >= rough
  )
  const step = (factor ?? 10) * magnitude
  return [0, 1, 2, 3, 4].map((index) => index * step)
}

interface PathSink {
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  bezierCurveTo(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x: number,
    y: number
  ): void
  closePath(): void
}

/**
 * Straight segments written as cubic curves. The monotone curve writes the
 * same commands, so the browser can morph one path into the other.
 */
export function straightCurve(context: PathSink) {
  // NaN draws a line, 0 and 1 the top and base edges of an area.
  let edge = Number.NaN
  let started = false
  let lastX = 0
  let lastY = 0
  return {
    areaStart() {
      edge = 0
    },
    areaEnd() {
      edge = Number.NaN
    },
    lineStart() {
      started = false
    },
    lineEnd() {
      if (edge) context.closePath()
      edge = 1 - edge
    },
    point(x: number, y: number) {
      if (!started) {
        started = true
        if (edge) context.lineTo(x, y)
        else context.moveTo(x, y)
      } else {
        const dx = x - lastX
        const dy = y - lastY
        context.bezierCurveTo(
          lastX + dx / 3,
          lastY + dy / 3,
          lastX + (dx * 2) / 3,
          lastY + (dy * 2) / 3,
          x,
          y
        )
      }
      lastX = x
      lastY = y
    },
  }
}

/** The Recharts curve for a curve option. */
export const curveTypeOf = (curve: CurveKey) =>
  curve === "smooth" ? ("monotone" as const) : straightCurve