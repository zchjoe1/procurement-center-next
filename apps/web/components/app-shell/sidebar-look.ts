import { cn } from "cn"

/**
 * ReUI Signal v1.0.0's shell look: a transparent sidebar over the page's
 * frame, and menu buttons/sub-buttons at 80% text and 60% icons at rest that
 * take the accent fill with full-strength text and icons when hovered or
 * active. Their 1px border stays transparent so the icon rail keeps its
 * centring. Descendant selectors style whichever sidebar sits inside the
 * element carrying them.
 */
export const SIDEBAR_LOOK = cn(
  "[--sidebar-border:transparent]",
  "[--sidebar:transparent]",
  "[&_[data-slot=sidebar-menu-button]]:border! [&_[data-slot=sidebar-menu-button]]:border-transparent!",
  "[&_[data-slot=sidebar-menu-sub-button]]:border! [&_[data-slot=sidebar-menu-sub-button]]:border-transparent!",
  "**:data-[slot=sidebar-menu-button]:text-accent-foreground/80 [&_[data-slot=sidebar-menu-button]>svg]:opacity-60",
  "**:data-[slot=sidebar-menu-sub-button]:text-accent-foreground/80 [&_[data-slot=sidebar-menu-sub-button]>svg]:opacity-60",
  "[&_[data-slot=sidebar-menu-button]:hover]:bg-accent! [&_[data-slot=sidebar-menu-button]:hover]:text-accent-foreground! [&_[data-slot=sidebar-menu-button]:hover>svg]:opacity-100",
  "[&_[data-slot=sidebar-menu-button][data-active]]:bg-accent! [&_[data-slot=sidebar-menu-button][data-active]]:text-accent-foreground! [&_[data-slot=sidebar-menu-button][data-active]>svg]:opacity-100",
  "[&_[data-slot=sidebar-menu-sub-button]:hover]:bg-accent! [&_[data-slot=sidebar-menu-sub-button]:hover]:text-accent-foreground! [&_[data-slot=sidebar-menu-sub-button]:hover>svg]:opacity-100",
  "[&_[data-slot=sidebar-menu-sub-button][data-active]]:bg-accent! [&_[data-slot=sidebar-menu-sub-button][data-active]>svg]:opacity-100",
  "[&_[data-slot=sidebar-menu-sub-button][data-active]]:text-accent-foreground!"
)
