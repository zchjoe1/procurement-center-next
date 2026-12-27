import { forwardRef, type ComponentProps } from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "cn"

/**
 * ReUI Progress: a composited scaleX fill bar. `value` (0–100) drives the
 * transform, while callers that animate the bar themselves (e.g. the page-load
 * top bar) can omit `value` and pass `style.transform` / `style.transition`
 * directly — those always win over the computed value.
 */
const progressVariants = cva("origin-left overflow-hidden bg-primary", {
  variants: {
    variant: {
      default: "h-1.5 w-full rounded-full",
      "top-bar": "pointer-events-none fixed inset-x-0 top-0 z-60 h-0.5",
    },
  },
  defaultVariants: {
    variant: "default",
  },
})

interface ProgressProps
  extends ComponentProps<"div">,
    VariantProps<typeof progressVariants> {
  /** 0–100; omit when driving transform externally. */
  value?: number
}

const Progress = forwardRef<HTMLDivElement, ProgressProps>(function Progress(
  { className, variant, value, style, ...props },
  ref
) {
  return (
    <div
      ref={ref}
      // Distinct from shadcn components/ui/progress.tsx's data-slot="progress".
      data-slot="reui-progress"
      data-variant={variant ?? "default"}
      role={value !== undefined ? "progressbar" : undefined}
      aria-valuemin={value !== undefined ? 0 : undefined}
      aria-valuemax={value !== undefined ? 100 : undefined}
      aria-valuenow={value}
      className={cn(progressVariants({ variant }), className)}
      style={{
        ...(value !== undefined
          ? { transform: `scaleX(${Math.max(0, Math.min(100, value)) / 100})` }
          : null),
        ...style,
      }}
      {...props}
    />
  )
})

export { Progress, progressVariants, type ProgressProps }
