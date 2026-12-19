import {
  Frame,
  FrameDescription,
  FrameHeader,
  FrameTitle,
} from "@/components/reui/frame"

import { Button } from "@/components/ui/button"
import { ConnectionSectionPanel } from "./connection-section-panel"
import { connectionSections } from "./data"
import { PlusIcon } from "lucide-react"

export function AppConnections() {
  return (
    <Frame className="w-full max-w-3xl">
      {/* Header */}
      <FrameHeader className="flex-row items-center justify-between">
        <div className="space-y-px">
          <FrameTitle>App Connections</FrameTitle>
          <FrameDescription>
            Manage third-party services for workflow automation.
          </FrameDescription>
        </div>

        <Button
          aria-label="Add connection"
          className="group/sliding relative overflow-hidden px-6"
        >
          <span className="inline-flex items-center transition-transform duration-300 group-hover/sliding:-translate-x-2">
            New Connection
          </span>

          <PlusIcon className="absolute right-2.5 translate-x-8 opacity-0 transition-[opacity,transform] duration-300 group-hover/sliding:translate-x-0 group-hover/sliding:opacity-100" aria-hidden="true" />
        </Button>
      </FrameHeader>

      {connectionSections.map((section) => (
        <ConnectionSectionPanel key={section.value} section={section} />
      ))}
    </Frame>
  )
}