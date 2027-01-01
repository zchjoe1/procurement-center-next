import type { CSSProperties } from "react"
import { cn } from "cn"

import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/reui/progress"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import type { Breakdown } from "./breakdown"
import { BROWSERS, type BrowserKey } from "./data"
import { formatCount, formatShare, formatSignedCount } from "./format"
import { BACK_ICON, UI_ICONS } from "./icons"
import {
  CAP_BOX,
  CAP_TRUNCATE,
  ChangeBadge,
  SliceDot,
  UnderLineBadge,
} from "./value-faces"

/** A share bar in its slice's own color. */
const barStyle = (color: string): CSSProperties & { "--c27-bar": string } => ({
  "--c27-bar": color,
})

/** The most rows any view holds: every browser, Other included. */
const ROWS = Object.keys(BROWSERS).length

/** Holds a row at the chevron's height when it has none, so every row,
 *  real or reserved, is one height. */
const OPEN_SLOT = <span aria-hidden="true" className="block size-6" />

// Each edge cell pads to the panel's own inset, so rows run edge to edge.
const EDGE = "first:ps-(--frame-panel-px) last:pe-(--frame-panel-px)"

/** Every slice with its visitors, its share and how it moved; a browser row
 *  opens its versions, and pointing at a row lights its slice. */
export function UsageTable({
  breakdown,
  noun,
  browser,
  line,
  focus,
  onFocusChange,
  onDrill,
  onBack,
  caption,
  amountLabel = "访问量",
  reserveRows = true,
  amountColumns = false,
  showTons = false,
}: {
  breakdown: Breakdown
  /** What a row is: Browser, Engine or Version. */
  noun: string
  /** The browser whose versions are open; its name heads the table. */
  browser: string | null
  /** The support line, as a share of every visitor and as its label. */
  line: { share: number; label: string }
  focus: string | null
  onFocusChange: (key: string | null) => void
  onDrill: (browser: BrowserKey) => void
  onBack: () => void
  caption: string
  /** 金额列的表头：demo 用「访问量」，接真数据时传「采购额（万元）」。 */
  amountLabel?: string
  /** 真数据按实际品类全量展示，不再按 demo 的 6 个浏览器预留空行。 */
  reserveRows?: boolean
  /** 计划页专用：第 3/4 列改显示「去年实际金额 / 差异金额」，不新增列。 */
  amountColumns?: boolean
  /** 采购分析页专用：金额列后加「数量（吨）」列。 */
  showTons?: boolean
}) {
  return (
    <Table>
      <TableCaption className="sr-only">{caption}</TableCaption>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className={cn("text-muted-foreground", EDGE, amountColumns && "w-40")}>
            {browser ? (
              // Its chevron sits on the rows' dot line.
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`${browser} 明细，返回全部品类`}
                onClick={onBack}
                className="-ms-1.5"
              >
                {BACK_ICON}
                <span className={CAP_BOX}>{browser}</span>
              </Button>
            ) : (
              noun
            )}
          </TableHead>
          <TableHead className={cn("text-muted-foreground text-end", amountColumns && "w-32")}>
            {amountLabel}
          </TableHead>
          {showTons ? (
            <TableHead className="text-muted-foreground w-24 text-end whitespace-nowrap">
              数量（吨）
            </TableHead>
          ) : null}
          <TableHead className={cn("text-muted-foreground @max-md/c27:hidden", amountColumns ? "w-32 text-end" : "w-36")}>
            {amountColumns ? "去年实际（万元）" : "占比"}
          </TableHead>
          <TableHead className={cn("text-muted-foreground text-end", amountColumns && "w-28", showTons && "@max-md/c27:hidden")}>
            {amountColumns ? "差异（万元）" : browser ? "占总计" : "较上期"}
          </TableHead>
          <TableHead className={cn("w-8", EDGE)}>
            <span className="sr-only">展开</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {breakdown.slices.map((slice) => {
          const drill = slice.drill
          const delta = slice.previous === null ? null : slice.visitors - slice.previous
          // The support line rules on versions, so only a version is flagged.
          const under = browser !== null && slice.ofAll < line.share
          return (
            <TableRow
              key={slice.key}
              data-focus={focus === slice.key ? "" : undefined}
              onPointerEnter={() => onFocusChange(slice.key)}
              onPointerLeave={() => onFocusChange(null)}
              onFocus={() => onFocusChange(slice.key)}
              onBlur={() => onFocusChange(null)}
              onClick={drill ? () => onDrill(drill) : undefined}
              className={cn(
                "data-focus:bg-muted/50",
                drill && "cursor-pointer"
              )}
            >
              <TableCell className={cn(EDGE, amountColumns && "w-40")}>
                <span className="flex h-5 min-w-0 items-center gap-2">
                  <SliceDot color={slice.color} />
                  <span className={cn("font-medium", CAP_TRUNCATE)}>
                    <span className="@md/c27:hidden">{slice.short}</span>
                    <span className="hidden @md/c27:inline">{slice.label}</span>
                  </span>
                  {under ? <UnderLineBadge line={line.label} /> : null}
                </span>
              </TableCell>
              <TableCell className={cn("text-end tabular-nums", amountColumns && "w-32 text-foreground font-medium")}>
                {formatCount(slice.visitors)}
              </TableCell>
              {showTons ? (
                <TableCell className="text-end tabular-nums">
                  {slice.tons === undefined ? "—" : formatCount(slice.tons)}
                </TableCell>
              ) : null}
              <TableCell className={cn("@max-md/c27:hidden", amountColumns && "w-32 text-end text-muted-foreground")}>
                {amountColumns ? (
                  <span className={cn("tabular-nums", CAP_BOX)}>
                    {slice.previous === null ? "—" : formatCount(slice.previous)}
                  </span>
                ) : (
                  <span className="flex h-5 items-center gap-2.5">
                    <div className="bg-muted-foreground/15 h-1.5 min-w-0 flex-1 overflow-hidden rounded-md">
                      <Progress
                        value={slice.share * 100}
                        aria-label={`${slice.name}, ${formatShare(slice.share)}`}
                        style={barStyle(slice.color)}
                        className="h-full rounded-md bg-(--c27-bar)"
                      />
                    </div>
                    <span className={cn("w-11 text-end tabular-nums", CAP_BOX)}>
                      {formatShare(slice.share)}
                    </span>
                  </span>
                )}
              </TableCell>
              <TableCell className={cn("text-end", amountColumns && "w-28", showTons && "@max-md/c27:hidden")}>
                {amountColumns ? (
                  delta === null || delta === 0 ? (
                    <Badge variant="outline">
                      <span className={cn(CAP_BOX, "tabular-nums")}>
                        {delta === null ? "—" : formatSignedCount(0)}
                      </span>
                    </Badge>
                  ) : (
                    // 与原生 ChangeBadge 同款：浅底胶囊 + 上下箭头，只是这里显示金额
                    <Badge variant={delta > 0 ? "success-light" : "destructive-light"}>
                      {delta > 0 ? UI_ICONS.up : UI_ICONS.down}
                      <span className="sr-only">{delta > 0 ? "增加" : "减少"}</span>
                      <span className={cn(CAP_BOX, "tabular-nums")}>
                        {formatSignedCount(delta)}
                      </span>
                    </Badge>
                  )
                ) : slice.change === null ? (
                  <span className="text-muted-foreground tabular-nums">
                    {formatShare(slice.ofAll)}
                  </span>
                ) : (
                  <ChangeBadge change={slice.change} />
                )}
              </TableCell>
              <TableCell className={EDGE}>
                {drill ? (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`展开 ${slice.name} 明细`}
                          onClick={(event) => {
                            // The row opens it too; one open per click.
                            event.stopPropagation()
                            onDrill(drill)
                          }}
                        />
                      }
                    >
                      {UI_ICONS.open}
                    </TooltipTrigger>
                    <TooltipContent>展开明细</TooltipContent>
                  </Tooltip>
                ) : (
                  OPEN_SLOT
                )}
              </TableCell>
            </TableRow>
          )
        })}
        {/* A view with fewer rows reserves the rest, so the totals stay on
            the panel's bottom edge and the card never changes height.
            真数据关掉预留，合计紧跟最后一条品类，不留空行。 */}
        {reserveRows
          ? Array.from(
              { length: Math.max(ROWS - breakdown.slices.length, 0) },
              (_, index) => (
                <TableRow
                  key={`reserved-${index}`}
                  aria-hidden="true"
                  className="invisible"
                >
                  <TableCell className={EDGE}>{OPEN_SLOT}</TableCell>
                  <TableCell colSpan={showTons ? 5 : 4} />
                </TableRow>
              )
            )
          : null}
      </TableBody>
      <TableFooter>
        <TableRow className="hover:bg-transparent">
          <TableCell className={cn("font-medium", EDGE, amountColumns && "w-40")}>合计</TableCell>
          <TableCell className={cn("text-end font-medium tabular-nums", amountColumns && "w-32")}>
            {formatCount(breakdown.total)}
          </TableCell>
          {showTons ? (
            <TableCell className="text-end font-medium tabular-nums">
              {formatCount(breakdown.totalTons ?? 0)}
            </TableCell>
          ) : null}
          <TableCell className={cn("@max-md/c27:hidden", amountColumns && "w-32 text-end")}>
            {amountColumns && breakdown.totalBefore !== null
              ? formatCount(breakdown.totalBefore)
              : null}
          </TableCell>
          {amountColumns && breakdown.totalBefore !== null ? (
            <TableCell className={cn("text-end tabular-nums", amountColumns && "w-28")}>
              {formatSignedCount(breakdown.total - breakdown.totalBefore)}
            </TableCell>
          ) : (
            /* Rows move in share points, which always total zero; the
               donut's center carries the visitor growth. */
            <TableCell className={showTons ? "@max-md/c27:hidden" : undefined} />
          )}
          <TableCell className={EDGE} />
        </TableRow>
      </TableFooter>
    </Table>
  )
}
