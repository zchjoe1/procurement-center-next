"use client"

import { useState } from "react"

import { CardGrid } from "@/components/blocks/card-7/components/card-grid"
import { SupplierGrid } from "@/components/blocks/card-3/components/investor-card"
import { SUPPLIER_CARDS, type SupplierProfile } from "@/components/blocks/card-3/components/data"
import { ContactDetailSheet } from "@/components/blocks/solution-crm-3/components/contact-detail-sheet"
import { Frame, FramePanel } from "@/components/reui/frame"
import { toast } from "sonner"

import { SupplierFilters } from "./supplier-filters"

export default function PreviewSuppliersPage() {
  const [selected, setSelected] = useState<SupplierProfile | null>(null)
  const [open, setOpen] = useState(false)
  const [filtered, setFiltered] = useState(SUPPLIER_CARDS)

  const handleView = (profile: SupplierProfile) => {
    setSelected(profile)
    setOpen(true)
  }

  return (
    <div className="supplier-preview flex w-full flex-col gap-6">
      <CardGrid />
      <Frame spacing="xs">
        <FramePanel className="p-0 shadow-none">
          <div className="px-(--frame-panel-header-px) py-(--frame-panel-header-py)">
            <SupplierFilters
              profiles={SUPPLIER_CARDS}
              total={SUPPLIER_CARDS.length}
              onChange={setFiltered}
            />
          </div>
        </FramePanel>
      </Frame>
      <SupplierGrid profiles={filtered} onView={handleView} />
      <ContactDetailSheet
        contact={selected?.contact ?? null}
        open={open}
        onOpenChange={setOpen}
        onLogEmail={(c) => {
          setOpen(false)
          toast.success("已记录联系", {
            description: `已记录与 ${c.name} 的联系，下一步：安排跟进。`,
          })
        }}
      />
    </div>
  )
}
