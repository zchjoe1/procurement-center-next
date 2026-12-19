import { memo } from "react"

import { SupplierCerts } from "./supplier-certs"

/**
 * 运营行：只保留供应商资质。缺货跑道图已按用户要求移除，不留空栏。
 */
export const OpsRow = memo(function OpsRow() {
  return (
    <section className="min-w-0" aria-label="供应商资质">
      <SupplierCerts />
    </section>
  )
})
