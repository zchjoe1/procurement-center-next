import { cn } from "cn"

import { NoiseTexture } from "./noise-texture"

// A photographic backdrop: a full-bleed Unsplash hero, softened by a
// `bg-background` scrim so the centered form keeps its contrast, and
// finished with the same fine noise grain auth-10 uses for a
// tactile, filmic feel.

const BACKGROUND_IMAGE =
  "https://images.unsplash.com/photo-1557804506-669a67965ba0?q=80&w=1374&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D"

export function AnimatedBackground({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden",
        className
      )}
    >
      <div className="bg-background absolute inset-0" />

      {/* Dark mode dims + desaturates the photo so it recedes behind the form;
          light mode shows it full-strength. */}
      <img
        src={BACKGROUND_IMAGE}
        alt=""
        decoding="async"
        fetchPriority="high"
        className="absolute inset-0 h-full w-full object-cover object-center dark:brightness-[0.65] dark:saturate-[0.4]"
      />

      {/* Light mode scrim: full-strength on sm+ (the look the boss signed
          off), stepped up on phones so the photo's subjects stop competing
          with the card when the viewport is narrow. */}
      <div className="bg-background/45 max-sm:bg-background/75 dark:bg-background/60 absolute inset-0" />

      <NoiseTexture
        className="text-foreground/[0.015] dark:text-foreground/[0.03]"
        frequency={0.5}
        octaves={5}
        slope={0.08}
        noiseOpacity={0.28}
      />
    </div>
  )
}