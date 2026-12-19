import { FramePanel } from "@/components/reui/frame"

import { ConnectionRow } from "./connection-row"
import type { ConnectionSection } from "./data"

// ── Connection Section Panel ──

export function ConnectionSectionPanel({
  section,
}: {
  section: ConnectionSection
}) {
  return (
    <FramePanel className="space-y-2">
      {/* ── Title and description ── */}
      <div>
        <h2 className="text-sm font-semibold">{section.title}</h2>
        <p className="text-muted-foreground text-sm">{section.description}</p>
      </div>

      {/* ── Connections ── */}
      <div>
        {section.items.map((item) => (
          <ConnectionRow item={item} key={item.name} />
        ))}
      </div>
    </FramePanel>
  )
}