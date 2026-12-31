import type { Metadata } from "next"

import { getNavItem } from "@/components/app-shell/data"
import { ControlsTabs } from "@/features/controls/components/controls-tabs"
import { requireAdminPage } from "@/lib/page-auth"

const PAGE = getNavItem("/ledger/controls")

export const metadata: Metadata = {
  title: PAGE.title,
  description: PAGE.description,
}

// The h1 is sr-only, for screen readers and the document outline, named
// as every other page's is, from its nav item.
export default async function ControlsPage() {
  await requireAdminPage()
  return (
    <>
      <h1 className="sr-only">{PAGE.title}</h1>
      <ControlsTabs />
    </>
  )
}
