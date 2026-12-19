"use client"

import { AuditHeaderControls } from "./audit-header"
import { useRangeControls } from "./range-controls"

/**
 * The log's range toggle and Export in the app header, before search and
 * notifications, at every width (2026-11-14 from lg, 2026-11-15 on phones
 * too, the developer's requests): the block's own controls from lg and
 * their compact form below it (audit-header.tsx), reading the log's state
 * through range-controls.ts. The page itself no longer carries them.
 */
export function TransactionsActions() {
  return <AuditHeaderControls {...useRangeControls()} />
}
