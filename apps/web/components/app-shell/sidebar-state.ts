// The Sidebar primitive saves its desktop open state to this cookie on every
// toggle, for 7 days: SIDEBAR_COOKIE_NAME in components/ui/sidebar.tsx, which
// does not export it. sidebar-state.test.ts fails if the two drift apart.
//
// This module has no "use client" on purpose: app/(app)/layout.tsx reads the
// cookie on the server, and a value imported from a client module would reach
// it as a client reference, not as the string.
export const SIDEBAR_STATE_COOKIE = "sidebar_state"

/** Open unless the cookie says "false", so a first visit, an expired cookie
 * or a value nobody wrote opens the sidebar, as it did before it persisted. */
export function isSidebarOpen(cookieValue: string | undefined) {
  return cookieValue !== "false"
}
