import { RouteActions } from "@/components/app-shell/route-actions"
import { ExportButton } from "@/features/dashboard/components/export-button"

// The Dashboard's actions in the app header, before search and notifications:
// Export, which saves the invoice queue's current view.
export default function DashboardActions() {
  return (
    <RouteActions href="/">
      <ExportButton />
    </RouteActions>
  )
}
