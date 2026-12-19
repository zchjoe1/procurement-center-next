import { type ReactNode } from "react"
import {
  HeartPulseIcon,
  TruckIcon,
  LeafIcon,
  ZapIcon,
  PaletteIcon,
  FlaskConicalIcon,
  VideoIcon,
  CoffeeIcon,
  MapIcon,
  Building2Icon,
  LayoutGridIcon,
  SmileIcon,
  StoreIcon,
} from "lucide-react"

import { type CustomerId } from "./data-types"

/** Each customer's own glyph, so no two rows share a mark. */
// prettier-ignore
export const CUSTOMER_ICONS: Record<CustomerId, ReactNode> = {
  kite:       <HeartPulseIcon aria-hidden="true" />,
  atlas:      <TruckIcon aria-hidden="true" />,
  greenleaf:  <LeafIcon aria-hidden="true" />,
  copperline: <ZapIcon aria-hidden="true" />,
  northwind:  <PaletteIcon aria-hidden="true" />,
  lumen:      <FlaskConicalIcon aria-hidden="true" />,
  orbit:      <VideoIcon aria-hidden="true" />,
  harbor:     <CoffeeIcon aria-hidden="true" />,
  summit:     <MapIcon aria-hidden="true" />,
  pinecrest:  <Building2Icon aria-hidden="true" />,
  mosaic:     <LayoutGridIcon aria-hidden="true" />,
  brightline: <SmileIcon aria-hidden="true" />,
  driftwood:  <StoreIcon aria-hidden="true" />,
}

/** Each customer's mark colour: a soft tile tinted by one text colour. */
export const CUSTOMER_TINTS: Record<CustomerId, string> = {
  kite: "text-orange-600 dark:text-orange-400",
  atlas: "text-blue-600 dark:text-blue-400",
  greenleaf: "text-green-600 dark:text-green-400",
  copperline: "text-yellow-600 dark:text-yellow-400",
  northwind: "text-violet-600 dark:text-violet-400",
  lumen: "text-pink-600 dark:text-pink-400",
  orbit: "text-zinc-600 dark:text-zinc-400",
  harbor: "text-amber-600 dark:text-amber-400",
  summit: "text-sky-600 dark:text-sky-400",
  pinecrest: "text-emerald-700 dark:text-emerald-400",
  mosaic: "text-indigo-600 dark:text-indigo-400",
  brightline: "text-teal-600 dark:text-teal-400",
  driftwood: "text-stone-600 dark:text-stone-400",
}
