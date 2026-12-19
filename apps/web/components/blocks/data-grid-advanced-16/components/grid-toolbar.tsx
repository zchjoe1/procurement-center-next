import {
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react"
import {
  Cascader,
  CascaderContent,
  CascaderEmpty,
  CascaderList,
  CascaderPanel,
  CascaderStatus,
  CascaderTrigger,
} from "@/components/reui/cascader/cascader"
import { CascaderItems } from "@/components/reui/cascader/cascader-item"
import {
  CascaderBreadcrumb,
  CascaderInput,
  CascaderNav,
} from "@/components/reui/cascader/cascader-nav"
import type { CascaderNode } from "@/components/reui/cascader/cascader-types"
import { Filters } from "@/components/reui/filters/filters"
import { countFilterRules } from "@/components/reui/filters/filters-query"
import type { FilterQuery } from "@/components/reui/filters/filters-types"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { FY_LABEL, FY_MONTHS, monthLabel } from "./data"
import { UI_ICONS } from "./icons"
import type { Compare } from "./model"
import { COMPACT_OPERATORS, STORE_FILTER_FIELDS } from "./store-filters"
import { KpiSwatch, TIP_DARK } from "./value-faces"

/** An icon button named by its tooltip. */
export function IconAction({
  label,
  button,
  children,
}: {
  label: string
  button: ReactElement
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={button}>{children}</TooltipTrigger>
      <TooltipContent className={TIP_DARK}>{label}</TooltipContent>
    </Tooltip>
  )
}

/** A dot on a tool that holds a change, so the header shows it at rest. */
function ChangeDot() {
  return (
    <span
      aria-hidden="true"
      className="bg-primary absolute end-1 top-1 size-1.5 rounded-full"
    />
  )
}

/** Always open at the head of the tool group; "/" focuses it, Escape clears. */
/** The pause after the last key before the grid filters. */
const SEARCH_PAUSE_MS = 160

export function HeaderSearch({
  searchRef,
  value,
  onChange,
}: {
  searchRef: RefObject<HTMLInputElement | null>
  value: string
  onChange: (value: string) => void
}) {
  // The field echoes each key; the grid filters once typing pauses. A change
  // from outside (a cleared filter, Show Stores) lands in the field as it comes.
  const [typed, setTyped] = useState(value)
  const [sent, setSent] = useState(value)
  const [seen, setSeen] = useState(value)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  if (value !== seen) {
    setSeen(value)
    if (value !== sent) setTyped(value)
  }
  useEffect(() => () => clearTimeout(timerRef.current), [])
  const send = (next: string, now = false) => {
    setTyped(next)
    clearTimeout(timerRef.current)
    const commit = () => {
      setSent(next)
      onChange(next)
    }
    if (now) commit()
    else timerRef.current = setTimeout(commit, SEARCH_PAUSE_MS)
  }
  return (
    // Lifted while focused, so its ring draws over the joined buttons.
    <InputGroup className="bg-background relative w-44 focus-within:z-10 max-sm:flex-1">
      <InputGroupAddon align="inline-start">{UI_ICONS.search}</InputGroupAddon>
      <InputGroupInput
        ref={searchRef}
        placeholder="Search stores"
        aria-label="Search stores"
        value={typed}
        onChange={(event) => send(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return
          send("", true)
          event.currentTarget.blur()
        }}
      />
      <InputGroupAddon align="inline-end">
        {typed.length === 0 ? (
          <Kbd>/</Kbd>
        ) : (
          <InputGroupButton
            aria-label="Clear search"
            size="icon-xs"
            onClick={() => {
              send("", true)
              searchRef.current?.focus()
            }}
          >
            {UI_ICONS.close}
          </InputGroupButton>
        )}
      </InputGroupAddon>
    </InputGroup>
  )
}

/** The dropdown builder: rules and AND/OR groups in one popover. */
export function FilterButton({
  query,
  onQueryChange,
}: {
  query: FilterQuery
  onQueryChange: (query: FilterQuery) => void
}) {
  const ruleCount = countFilterRules(query)
  return (
    <Filters
      variant="advanced"
      advancedMode="popover"
      advancedAlign="end"
      size="sm"
      fields={STORE_FILTER_FIELDS}
      operatorLabels={COMPACT_OPERATORS}
      className="w-lg [--filter-field-width:8rem] [--filter-operator-width:6.5rem] [--filter-value-width:8rem]"
      query={query}
      onQueryChange={onQueryChange}
      trigger={
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="relative"
          aria-label={
            ruleCount > 0
              ? `Filter, ${ruleCount} ${ruleCount === 1 ? "rule" : "rules"}`
              : "Filter"
          }
        >
          {UI_ICONS.filter}
          {ruleCount > 0 ? <ChangeDot /> : null}
        </Button>
      }
    />
  )
}

/** The hideable KPIs, grouped by what they read. */
export const COLUMN_TREE: CascaderNode[] = [
  {
    value: "group-sales",
    label: "Sales",
    icon: UI_ICONS.store,
    children: [
      {
        value: "netSales",
        label: "Net Sales",
        icon: <KpiSwatch id="netSales" />,
        keywords: ["revenue", "turnover"],
      },
      {
        value: "goal",
        label: "Goal Pace",
        icon: UI_ICONS.target,
        keywords: ["target", "plan"],
      },
      {
        value: "orders",
        label: "Orders",
        icon: <KpiSwatch id="orders" />,
        keywords: ["transactions"],
      },
      {
        value: "customers",
        label: "Customers",
        icon: <KpiSwatch id="customers" />,
        keywords: ["shoppers"],
      },
    ],
  },
  {
    value: "group-basket",
    label: "Basket",
    icon: UI_ICONS.format,
    children: [
      {
        value: "aov",
        label: "Avg Order",
        icon: <KpiSwatch id="aov" />,
        keywords: ["basket", "ticket"],
      },
      {
        value: "upt",
        label: "Units per Order",
        icon: <KpiSwatch id="upt" />,
        keywords: ["upt", "items"],
      },
      {
        value: "margin",
        label: "Gross Margin",
        icon: <KpiSwatch id="margin" />,
        keywords: ["profit", "markdown"],
      },
    ],
  },
  {
    value: "group-health",
    label: "Health",
    icon: UI_ICONS.trend,
    children: [
      {
        value: "returnRate",
        label: "Return Rate",
        icon: <KpiSwatch id="returnRate" />,
        keywords: ["refunds"],
      },
      {
        value: "momentum",
        label: "Momentum",
        icon: UI_ICONS.trend,
        keywords: ["improving", "kpis up"],
      },
    ],
  },
]

export function ColumnsMenu({
  value,
  onValueChange,
}: {
  value: string[]
  onValueChange: (value: string[]) => void
}) {
  return (
    <Cascader
      multiple
      items={COLUMN_TREE}
      value={value}
      // Deep search reaches a KPI inside its group without drilling first.
      searchScope="deep"
      revealSelected={false}
      onValueChange={(next) => onValueChange(next)}
    >
      <IconAction
        label="Columns"
        button={
          <CascaderTrigger
            showIcon={false}
            render={
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Columns"
              />
            }
          />
        }
      >
        {UI_ICONS.columns}
      </IconAction>
      <CascaderContent align="end" className="w-64">
        <CascaderPanel>
          <CascaderNav>
            <CascaderInput placeholder="Search columns" />
          </CascaderNav>
          <CascaderBreadcrumb />
          <CascaderEmpty />
          <CascaderList>
            <CascaderItems />
          </CascaderList>
          <CascaderStatus />
        </CascaderPanel>
      </CascaderContent>
    </Cascader>
  )
}

/** The exports a browser can honestly make, over the rows in view. */
export function ExportMenu({
  count,
  unit,
  onCsv,
  onCopyTable,
}: {
  count: number
  /** "stores", "markets" or "regions". */
  unit: string
  onCsv: () => void
  onCopyTable: () => void
}) {
  const empty = count === 0
  return (
    <DropdownMenu>
      <IconAction
        label="Export"
        button={
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Export"
              />
            }
          />
        }
      >
        {UI_ICONS.download}
      </IconAction>
      <DropdownMenuContent align="end" className="w-auto min-w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Download</DropdownMenuLabel>
          <DropdownMenuItem disabled={empty} onClick={onCsv}>
            {UI_ICONS.spreadsheet}
            KPIs as CSV
            <DropdownMenuShortcut>
              {count} {unit}
            </DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Clipboard</DropdownMenuLabel>
          <DropdownMenuItem disabled={empty} onClick={onCopyTable}>
            {UI_ICONS.table}
            Copy as Table
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const MONTH_ITEMS = FY_MONTHS.map((month) => ({
  value: String(month),
  label: monthLabel(month),
}))

export function MonthSelect({
  month,
  onChange,
}: {
  month: number
  onChange: (month: number) => void
}) {
  return (
    <Select
      value={String(month)}
      items={MONTH_ITEMS}
      onValueChange={(value) => {
        const next = MONTH_ITEMS.find((item) => item.value === value)
        if (next) onChange(Number(next.value))
      }}
    >
      <SelectTrigger aria-label="Month" className="bg-background w-32">
        {UI_ICONS.calendar}
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end" alignItemWithTrigger={false}>
        <SelectGroup>
          <SelectLabel>{FY_LABEL}</SelectLabel>
          {[...MONTH_ITEMS].reverse().map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}