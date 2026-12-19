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

import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { IconPlaceholder } from "./icon-placeholder"

import { PRIOR_FY_LABEL } from "./data"
import { UI_ICONS } from "./icons"

/** The hideable columns, grouped by what they show. Store and the control
 *  columns are fixed, so they never appear here. */
export const COLUMN_TREE: CascaderNode[] = [
  {
    value: "group-details",
    label: "Store Details",
    icon: (
      <IconPlaceholder
        lucide="InfoIcon"
        tabler="IconInfoCircle"
        hugeicons="InformationCircleIcon"
        phosphor="InfoIcon"
        remixicon="RiInformationLine"
        className="size-4"
        aria-hidden="true"
      />
    ),
    children: [
      { value: "status", label: "Status", keywords: ["refit", "trading"] },
      { value: "manager", label: "Manager", keywords: ["owner", "area"] },
      { value: "region", label: "Region" },
      { value: "format", label: "Format", keywords: ["flagship", "outlet"] },
      { value: "opened", label: "Opened", keywords: ["date", "age"] },
    ],
  },
  {
    value: "group-sales",
    label: "Sales",
    icon: (
      <IconPlaceholder
        lucide="BanknoteIcon"
        tabler="IconCashBanknote"
        hugeicons="Money01Icon"
        phosphor="MoneyIcon"
        remixicon="RiCashLine"
        className="size-4"
        aria-hidden="true"
      />
    ),
    children: [
      { value: "salesRank", label: "Sales #", keywords: ["rank", "position"] },
      { value: "sales", label: "Net Sales", keywords: ["revenue"] },
      { value: "yoy", label: "YoY", keywords: ["growth", "change"] },
      {
        value: "salesPerM2",
        label: "Sales per m²",
        keywords: ["density", "area", "space"],
      },
    ],
  },
  {
    value: "group-profit",
    label: "Profit",
    icon: (
      <IconPlaceholder
        lucide="ChartLineIcon"
        tabler="IconChartLine"
        hugeicons="Analytics01Icon"
        phosphor="ChartLineIcon"
        remixicon="RiLineChartLine"
        className="size-4"
        aria-hidden="true"
      />
    ),
    children: [
      {
        value: "profitRank",
        label: "Profit #",
        keywords: ["rank", "position"],
      },
      { value: "profit", label: "Profit", keywords: ["operating", "heat"] },
      {
        value: "change",
        label: `vs ${PRIOR_FY_LABEL}`,
        keywords: ["change", "prior", "diverging"],
      },
      { value: "margin", label: "Margin", keywords: ["ratio", "percent"] },
    ],
  },
]

export function ColumnsMenu({
  value,
  onValueChange,
}: {
  /** The visible hideable column ids. */
  value: string[]
  onValueChange: (value: string[]) => void
}) {
  return (
    <Cascader
      multiple
      items={COLUMN_TREE}
      value={value}
      // Deep search reaches a column two levels down without drilling first.
      searchScope="deep"
      revealSelected={false}
      onValueChange={(next) => onValueChange(next)}
    >
      <Tooltip>
        <TooltipTrigger
          render={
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
        </TooltipTrigger>
        <TooltipContent>Columns</TooltipContent>
      </Tooltip>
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