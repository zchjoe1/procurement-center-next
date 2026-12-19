import { cn } from "cn"

import { Button } from "@/components/ui/button"

import { type HeaderControls } from "./header-controls"
import { UI_ICONS } from "./icons"

/**
 * What is left of the block's page header: its two buttons, in the app
 * header at every width (header-actions.tsx renders it), as Transactions'
 * range and Export are. The page keeps no row of its own, so the chart
 * starts under the app header.
 *
 * - The title and description went on 2026-11-14, as on the Dashboard and
 *   Transactions (the developer's request on both): the breadcrumb names
 *   the page, and the route keeps an sr-only h1 for screen readers.
 * - The status badge beside the title (Enforcing, or Lockdown) went on
 *   2026-11-15, the developer's request. Lockdown still shows where it is
 *   set, on its switch under Safeguards, and in the toast that answers it.
 * - The buttons moved to the app header on 2026-11-14 from lg, and on
 *   2026-11-15 on phones too (the developer's request, as on Transactions).
 *
 * From sm they are the block's buttons, unchanged: the pair is 199px, and
 * the header has that from 445px (at 768, beside the open sidebar, 89px are
 * left over). Below sm a phone's header has 130px for them at 375px and 115
 * at 360, beside the trail, search and notifications, so each button is its
 * 28px icon, 64px the pair, and carries its label for a screen reader.
 * Transactions' pair needs 245px and swaps at lg; this one fits sooner, so
 * it keeps the block's own buttons wherever they fit.
 */
export function FirewallHeaderControls({
  onTestRequest,
  onNewRule,
  className,
}: HeaderControls & { className?: string }) {
  return (
    <div className={cn("flex shrink-0 items-center gap-2", className)}>
      <Button
        type="button"
        variant="outline"
        className="max-sm:hidden"
        onClick={(event) => onTestRequest(event.currentTarget)}
      >
        {UI_ICONS.flask}
        Test Action
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="Test Action"
        className="sm:hidden"
        onClick={(event) => onTestRequest(event.currentTarget)}
      >
        {UI_ICONS.flask}
      </Button>
      <Button
        type="button"
        className="max-sm:hidden"
        onClick={(event) => onNewRule(event.currentTarget)}
      >
        {UI_ICONS.plus}
        New Rule
      </Button>
      <Button
        type="button"
        size="icon"
        aria-label="New Rule"
        className="sm:hidden"
        onClick={(event) => onNewRule(event.currentTarget)}
      >
        {UI_ICONS.plus}
      </Button>
    </div>
  )
}
