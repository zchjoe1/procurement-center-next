import type { Metadata } from "next"

import { getNavItem } from "@/components/app-shell/data"
import { Page as UsersPage } from "@/components/blocks/solution-users-1/page"
import { requireAdminPage } from "@/lib/page-auth"

const PAGE = getNavItem("/admin/users")

export const metadata: Metadata = {
  title: PAGE.title,
  description: PAGE.description,
}

export default async function AdminUsersPage() {
  await requireAdminPage()
  return (
    <>
      <h1 className="sr-only">{PAGE.title}</h1>
      <UsersPage />
    </>
  )
}
