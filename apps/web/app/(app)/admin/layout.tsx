import type { ReactNode } from "react"

import { requireAdminPage } from "@/lib/page-auth"

/**
 * /admin/* 布局级纵深鉴权：即使请求绕过 proxy.ts，也强制校验管理员角色。
 */
export default async function AdminLayout({
  children,
}: {
  children: ReactNode
}) {
  await requireAdminPage()
  return <>{children}</>
}
