"use client"

import { FirewallHeaderControls } from "./firewall-header"
import { useHeaderControls } from "./header-controls"

/**
 * The console's Test Action and New Rule in the app header, before search
 * and notifications, at every width (2026-11-14 from lg, 2026-11-15 on
 * phones too, the developer's request), as Transactions' controls are: the
 * block's own buttons from sm and their icons below it
 * (firewall-header.tsx), opening the console's dialog and sheet through
 * header-controls.ts. The page itself no longer carries them.
 */
export function ControlsActions() {
  return <FirewallHeaderControls {...useHeaderControls()} />
}
