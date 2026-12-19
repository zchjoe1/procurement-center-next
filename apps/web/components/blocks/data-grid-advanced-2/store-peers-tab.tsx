import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import {
  Item,
  ItemActions,
  ItemContent,
  ItemTitle,
} from "@/components/ui/item"

import { REGION_LABEL } from "./data"
import { SheetSection } from "./sheet-section"
import { formatCompactCurrency, type StoreRecord } from "./store-metrics"
import { type SectionState } from "./store-overview-tab"
import { DIRECTION_TEXT, MarginFace } from "./value-faces"

/** The region's stores by operating profit, best first. */
export function peersOf(store: StoreRecord, stores: StoreRecord[]) {
  return stores
    .filter((peer) => peer.region === store.region)
    .sort((a, b) => b.operatingProfit - a.operatingProfit)
}

function PeerLine({
  peer,
  rank,
  current = false,
}: {
  peer: StoreRecord
  rank: number
  current?: boolean
}) {
  return (
    <>
      <span className="text-muted-foreground w-5 shrink-0 text-xs tabular-nums">
        {rank}
      </span>
      <ItemContent className="min-w-0">
        <ItemTitle className="max-w-full min-w-0 font-normal">
          <span className="min-w-0 truncate">{peer.name}</span>
          {current ? (
            <Badge variant="outline" className="shrink-0">
              This store
            </Badge>
          ) : null}
        </ItemTitle>
      </ItemContent>
      <ItemActions className="gap-3">
        <span
          className={cn(
            "text-sm tabular-nums",
            peer.operatingProfit < 0 ? DIRECTION_TEXT.down : "text-foreground"
          )}
        >
          {formatCompactCurrency(peer.operatingProfit)}
        </span>
        <span className="flex w-14 justify-end">
          <MarginFace margin={peer.margin} />
        </span>
      </ItemActions>
    </>
  )
}

export function StorePeersTab({
  store,
  peers,
  sections,
  onOpenStore,
}: {
  store: StoreRecord
  peers: StoreRecord[]
  sections: SectionState
  onOpenStore: (id: string) => void
}) {
  return (
    <SheetSection
      title="Region Peers"
      description={`${REGION_LABEL[store.region]} stores by operating profit`}
      open={sections.isOpen("peers")}
      onOpenChange={(open) => sections.setOpen("peers", open)}
    >
      {/* Rows overhang the inset by their own padding, so names keep the spine. */}
      <ol className="-mx-2.5 flex flex-col gap-0.5">
        {peers.map((peer, index) => (
          <li key={peer.id}>
            {peer.id === store.id ? (
              <Item size="xs" variant="muted" aria-current="true">
                <PeerLine peer={peer} rank={index + 1} current />
              </Item>
            ) : (
              <Item
                size="xs"
                render={
                  <button type="button" onClick={() => onOpenStore(peer.id)} />
                }
                className="hover:bg-muted cursor-pointer text-start"
              >
                <PeerLine peer={peer} rank={index + 1} />
              </Item>
            )}
          </li>
        ))}
      </ol>
    </SheetSection>
  )
}