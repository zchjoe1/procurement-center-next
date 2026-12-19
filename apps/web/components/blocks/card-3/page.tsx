import { SupplierCard } from "./components/investor-card"
import { SUPPLIER_CARDS } from "./components/data"

export function Page() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6">
      <SupplierCard profile={SUPPLIER_CARDS[0]} onView={() => {}} />
    </div>
  )
}
