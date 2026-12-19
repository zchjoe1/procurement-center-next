import { Badge } from "@/components/reui/badge"
import { Frame, FramePanel } from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"

import { Button } from "@/components/ui/button"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "@/components/ui/item"
import { Separator } from "@/components/ui/separator"
import { SUPPLIER_CARDS, type SupplierProfile } from "./data"
import { CircleCheckIcon, ArrowUpRightIcon } from "lucide-react"

export function SupplierCard({
  profile,
  onView,
}: {
  profile: SupplierProfile
  onView: (profile: SupplierProfile) => void
}) {
  return (
    <Frame spacing="xs" className="bg-muted/50 dark:bg-muted/10 w-full max-w-[408px]">
      <FramePanel className="text-card-foreground isolate px-4 py-4 sm:px-5">
        <div className="relative z-10 flex flex-col gap-5">
          <div className="relative isolate overflow-visible">
            <div className="relative z-10 flex items-center gap-5">
              <IconTile
                variant="elevated"
                className="overflow-hidden border-4 [--icon-tile-size:--spacing(20)]"
              >
                <img
                  src={profile.avatarSrc}
                  alt={profile.name}
                  className="size-full object-cover object-top"
                  loading="lazy"
                />
              </IconTile>

              <div className="flex min-w-0 flex-col gap-2">
                <h2 className="truncate text-sm leading-tight font-semibold">
                  {profile.name}
                </h2>
                <div className="flex flex-wrap items-center gap-1">
                  <Badge variant="success-light" radius="full">
                    <CircleCheckIcon aria-hidden="true" />
                    {profile.status}
                  </Badge>
                  <Badge
                    variant={
                      profile.qualification === "已过期"
                        ? "destructive-light"
                        : profile.qualification === "即将到期"
                          ? "warning-light"
                          : "info-light"
                    }
                    radius="full"
                    size="sm"
                  >
                    {profile.qualification}
                  </Badge>
                </div>
                <p className="text-muted-foreground truncate text-xs">
                  {profile.email}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-muted/60 grid grid-cols-[1fr_auto_1fr_auto_1fr] overflow-hidden rounded-lg border">
            {profile.stats.map((stat, index) => (
              <div key={stat.label} className="contents">
                <Item
                  variant="muted"
                  size="sm"
                  className="justify-center bg-transparent px-2 py-3"
                >
                  <ItemContent className="items-center gap-1">
                    <ItemTitle className="text-sm leading-none font-medium tabular-nums">
                      {stat.value}
                    </ItemTitle>
                    <ItemDescription className="line-clamp-1 text-xs leading-tight">
                      {stat.label}
                    </ItemDescription>
                  </ItemContent>
                </Item>
                {index < profile.stats.length - 1 ? (
                  <Separator orientation="vertical" className="my-2.5" />
                ) : null}
              </div>
            ))}
          </div>

          <ItemGroup className="gap-0!">
            {profile.sources.map((source, index) => (
              <div key={source.name} className="contents">
                <Item size="sm" className="flex-nowrap px-0 py-0">
                  <ItemMedia>
                    <IconTile
                      variant="elevated"
                      size="sm"
                      className={source.tileClassName}
                    >
                      {source.icon}
                    </IconTile>
                  </ItemMedia>

                  <ItemContent className="min-w-0">
                    <ItemTitle className="w-full min-w-0">
                      <span className="truncate text-sm leading-5 font-medium">
                        {source.name}
                      </span>
                    </ItemTitle>
                  </ItemContent>

                  <ItemActions className="shrink-0">
                    <span className="text-muted-foreground text-xs leading-5 font-medium tabular-nums">
                      {source.amount}
                    </span>
                  </ItemActions>
                </Item>
                {index < profile.sources.length - 1 ? (
                  <ItemSeparator className="my-2.5 border-t border-dashed bg-transparent" />
                ) : null}
              </div>
            ))}
          </ItemGroup>

          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-10! w-full"
            onClick={() => onView(profile)}
          >
            <ArrowUpRightIcon aria-hidden="true" />
            查看供应商档案
          </Button>
        </div>
      </FramePanel>
    </Frame>
  )
}

export function SupplierGrid({
  profiles = SUPPLIER_CARDS,
  onView,
}: {
  profiles?: SupplierProfile[]
  onView: (profile: SupplierProfile) => void
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {profiles.map((profile) => (
        <SupplierCard key={profile.name} profile={profile} onView={onView} />
      ))}
    </div>
  )
}
