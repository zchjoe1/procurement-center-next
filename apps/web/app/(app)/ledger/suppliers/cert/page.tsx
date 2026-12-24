import type { Metadata } from "next"
import { cookies } from "next/headers"

import { getNavItem } from "@/components/app-shell/data"
import { SupplierCertView } from "@/features/ledger/suppliers/supplier-cert-view"
import { SESSION_COOKIE, getSessionUser } from "@/lib/auth"
import { getSupplierCerts, getSupplierOptions } from "@/lib/supplier-certs"

const PAGE = getNavItem("/ledger/suppliers")

export const metadata: Metadata = {
  title: `${PAGE.title} · 资质管理`,
  description: "供应商资质证件的类型、证号与到期情况；30 天内到期与已过期单独标出。",
}

/**
 * 供应商资质管理。
 *
 * 数据直读 Prisma 的 supplier_doc（doc_kind='cert'、未被替代），到期口径与
 * `/api/cert-alerts` 一致：daysLeft ≤ 30 进入预警、负数即已过期。
 * 页面外壳全部复用 ReUI（Frame / DataGrid / Badge / Alert / Empty），无手写表格。
 */
export default async function SupplierCertPage() {
  const [data, cookieStore] = await Promise.all([
    getSupplierCerts(),
    cookies(),
  ])
  const user = await getSessionUser(cookieStore.get(SESSION_COOKIE)?.value)
  const canUpload = user?.role === "admin"
  const supplierOptions = canUpload ? await getSupplierOptions() : undefined

  return (
    <>
      <h1 className="sr-only">{PAGE.title} · 资质管理</h1>
      <SupplierCertView
        data={data}
        canUpload={canUpload}
        supplierOptions={supplierOptions}
      />
    </>
  )
}
