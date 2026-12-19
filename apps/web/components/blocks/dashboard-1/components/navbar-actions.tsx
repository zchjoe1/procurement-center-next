import { useState } from "react"
import { format } from "date-fns"
import { type DateRange } from "react-day-picker"
import { toast } from "sonner"
import { CalendarIcon, DownloadIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

import {
  DEFAULT_REPORT_RANGE,
  REPORT_MAX_DATE,
  REPORT_MIN_DATE,
  type ReportDateRange,
} from "./data"

type DateRangePreset = {
  id: string
  label: string
  range: ReportDateRange
}

const reportRange = (
  fromMonth: number,
  fromDay: number,
  toMonth: number,
  toDay: number,
  year = 2026
): ReportDateRange => ({
  from: new Date(year, fromMonth, fromDay),
  to: new Date(year, toMonth, toDay),
})

const preset = (
  id: string,
  label: string,
  range: ReportDateRange
): DateRangePreset => ({ id, label, range })

const REPORT_RANGE_PRESETS: DateRangePreset[] = [
  preset("today", "今日", reportRange(5, 10, 5, 10)),
  preset("yesterday", "昨日", reportRange(5, 9, 5, 9)),
  preset("last7", "近 7 天", reportRange(5, 4, 5, 10)),
  preset("last30", "近 30 天", DEFAULT_REPORT_RANGE),
  preset("monthToDate", "本月至今", reportRange(5, 1, 5, 10)),
  preset("lastMonth", "上月", reportRange(4, 1, 4, 31)),
  preset("yearToDate", "本年至今", reportRange(0, 1, 5, 10)),
  preset("lastYear", "去年", reportRange(0, 1, 11, 31, 2025)),
]

function isSameRange(first: ReportDateRange, second: DateRange) {
  const secondFrom = second.from
  const secondTo = second.to ?? second.from

  return (
    Boolean(secondFrom && secondTo) &&
    first.from.getTime() === secondFrom?.getTime() &&
    first.to.getTime() === secondTo?.getTime()
  )
}

function normalizeRange(
  range: DateRange | undefined,
  fallback: ReportDateRange
): ReportDateRange {
  if (!range?.from) return fallback

  const from = range.from
  const to = range.to ?? range.from

  return from.getTime() <= to.getTime() ? { from, to } : { from: to, to: from }
}

function formatReportRange(range: ReportDateRange) {
  return `${format(range.from, "yyyy年M月d日")} - ${format(range.to, "yyyy年M月d日")}`
}

function getMatchingPreset(range: DateRange | undefined) {
  if (!range?.from || !range.to) return undefined
  const normalizedRange = normalizeRange(range, DEFAULT_REPORT_RANGE)

  return REPORT_RANGE_PRESETS.find((preset) =>
    isSameRange(preset.range, normalizedRange)
  )
}

function ReportDateRangePicker({
  range: committedRange,
  onRangeChange,
}: {
  range: ReportDateRange
  onRangeChange: (range: ReportDateRange) => void
}) {
  const [open, setOpen] = useState(false)
  const [draftRange, setDraftRange] = useState<DateRange | undefined>(
    committedRange
  )

  const selectedPresetId = getMatchingPreset(draftRange ?? committedRange)?.id

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setDraftRange(committedRange)
    }

    setOpen(nextOpen)
  }

  function handleApply() {
    onRangeChange(normalizeRange(draftRange, committedRange))
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="group/pick-date w-[250px] max-w-full justify-between leading-none font-normal tabular-nums"
          >
            <span className="truncate">
              {formatReportRange(committedRange)}
            </span>
            <CalendarIcon
              className="text-muted-foreground/80 group-hover/pick-date:text-foreground shrink-0 transition-colors"
              aria-hidden="true"
            />
          </Button>
        }
      />
      <PopoverContent align="end" className="w-auto p-0">
        <div className="flex flex-col">
          <div className="flex flex-col sm:grid sm:grid-cols-[10rem_1fr]">
            <div className="border-border flex flex-wrap gap-1 border-b p-2 sm:flex-col sm:border-r sm:border-b-0">
              {REPORT_RANGE_PRESETS.map((preset) => {
                const selected = selectedPresetId === preset.id

                return (
                  <Button
                    key={preset.id}
                    type="button"
                    size="sm"
                    variant={selected ? "secondary" : "ghost"}
                    className={
                      selected
                        ? "justify-start"
                        : "text-muted-foreground justify-start"
                    }
                    onClick={() => setDraftRange(preset.range)}
                  >
                    {preset.label}
                  </Button>
                )
              })}
            </div>
            <Calendar
              mode="range"
              selected={draftRange}
              onSelect={setDraftRange}
              numberOfMonths={2}
              defaultMonth={draftRange?.from ?? committedRange.from}
              disabled={[
                { before: REPORT_MIN_DATE },
                { after: REPORT_MAX_DATE },
              ]}
            />
          </div>
          <div className="border-border flex items-center justify-between gap-2 border-t px-3 py-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setDraftRange(DEFAULT_REPORT_RANGE)}
            >
              Reset
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDraftRange(committedRange)
                  setOpen(false)
                }}
              >
                Cancel
              </Button>
              <Button type="button" size="sm" onClick={handleApply}>
                Apply
              </Button>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function NavbarActions({
  range,
  onRangeChange,
}: {
  range: ReportDateRange
  onRangeChange: (range: ReportDateRange) => void
}) {
  function handleExport() {
    toast.success("导出已加入队列", {
      description: `正在生成 ${formatReportRange(range)} 的报告。`,
    })
  }

  return (
    <div className="flex shrink-0 items-center gap-2">
      <ReportDateRangePicker range={range} onRangeChange={onRangeChange} />

      <Button size="sm" type="button" onClick={handleExport}>
        <DownloadIcon
          aria-hidden="true"
        />
        <span className="hidden sm:block">导出</span>
      </Button>
    </div>
  )
}