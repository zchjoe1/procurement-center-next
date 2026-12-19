import { type ReactNode } from "react"
import {
  type FilterField,
  type FilterLabels,
  type FilterOperator,
  type FilterValueDisplayContext,
} from "@/components/reui/filters/filters-types"

import {
  COUNTRIES,
  HTTP_METHODS,
  isCountryCode,
  isManagedListId,
  isServiceId,
  MANAGED_LISTS,
  payeeName,
  PAYEES,
  SERVICES,
} from "./data"
import { parseRange } from "./firewall-engine"
import { FIELD_ICONS, LIST_ICONS, SERVICE_ICONS } from "./icons"
import {
  CountryFace,
  FirstFacePlus,
  ManagedListFace,
  ServiceFace,
} from "./value-faces"

const op = (
  value: string,
  label: string,
  inverse?: string,
  arity: FilterOperator["arity"] = "one"
): FilterOperator => ({ value, label, inverse, arity })

const ANY_OF = [
  op("is_any_of", "is any of", "is_none_of", "many"),
  op("is_none_of", "is none of", "is_any_of", "many"),
]

const TEXT_OPERATORS = [
  op("starts_with", "starts with"),
  op("contains", "contains", "not_contains"),
  op("not_contains", "does not contain", "contains"),
  op("is", "is", "is_not"),
  op("is_not", "is not", "is"),
]

/** Option rows show the value's face; a badge face stands in for its label,
 *  which stays for search and the accessible name. */
const FACE_MENU =
  "[&_[data-slot=filter-menu-icon]]:text-foreground [&_[data-slot=filter-menu-icon]+span]:sr-only [&_[role=option]]:min-h-8"

const faceValue = (face: (value: string) => ReactNode, empty: string) =>
  function FaceValue({ values }: FilterValueDisplayContext) {
    return (
      <FirstFacePlus values={values.map(String)} face={face} empty={empty} />
    )
  }

export const RULE_FIELDS: FilterField[] = [
  {
    id: "ip",
    label: "Source IP",
    icon: FIELD_ICONS.ip,
    type: "text",
    operators: [
      op("in_range", "is in", "not_in_range"),
      op("not_in_range", "is not in", "in_range"),
    ],
    placeholder: "203.0.113.0/24",
    validate: ({ value }) => {
      const parsed = parseRange(String(value ?? ""))
      return parsed.ok ? null : parsed.error
    },
    renderValue: ({ values }) => String(values[0] ?? ""),
  },
  {
    id: "payee",
    label: "Payee",
    icon: FIELD_ICONS.payee,
    type: "select",
    searchable: true,
    operators: ANY_OF,
    options: PAYEES.map((payee) => ({
      value: payee.id,
      label: payee.name,
      keywords: [payee.id],
    })),
    renderValue: faceValue((value) => payeeName(value), "any payee"),
  },
  {
    id: "list",
    label: "Payee list",
    icon: FIELD_ICONS.list,
    type: "select",
    operators: ANY_OF,
    options: MANAGED_LISTS.map((list) => ({
      value: list.id,
      label: list.label,
      icon: LIST_ICONS[list.id],
    })),
    renderValue: faceValue(
      (value) =>
        isManagedListId(value) ? <ManagedListFace list={value} /> : value,
      "any list"
    ),
  },
  {
    id: "country",
    label: "Country",
    icon: FIELD_ICONS.country,
    type: "select",
    searchable: true,
    operators: ANY_OF,
    className: FACE_MENU,
    options: COUNTRIES.map((country) => ({
      value: country.code,
      label: country.name,
      keywords: [country.code],
      icon: (
        <span aria-hidden="true">
          <CountryFace code={country.code} />
        </span>
      ),
    })),
    renderValue: faceValue(
      (value) =>
        isCountryCode(value) ? (
          <CountryFace code={value} named={false} />
        ) : (
          value
        ),
      "any country"
    ),
  },
  {
    id: "asn",
    label: "ASN",
    icon: FIELD_ICONS.asn,
    type: "number",
    operators: [op("eq", "is", "neq"), op("neq", "is not", "eq")],
    placeholder: "64498",
  },
  {
    id: "method",
    label: "Type",
    icon: FIELD_ICONS.method,
    type: "select",
    operators: ANY_OF,
    options: HTTP_METHODS.map((method) => ({ value: method, label: method })),
    renderValue: faceValue((method) => method, "any type"),
  },
  {
    id: "path",
    label: "Action",
    icon: FIELD_ICONS.path,
    type: "text",
    operators: TEXT_OPERATORS,
    placeholder: "role.",
    renderValue: ({ values }) => String(values[0] ?? ""),
  },
  {
    id: "service",
    label: "Entity",
    icon: FIELD_ICONS.service,
    type: "select",
    operators: ANY_OF,
    options: SERVICES.map((service) => ({
      value: service.id,
      label: service.id,
      icon: SERVICE_ICONS[service.id],
    })),
    renderValue: faceValue(
      (value) => (isServiceId(value) ? <ServiceFace service={value} /> : value),
      "any entity"
    ),
  },
  {
    id: "userAgent",
    label: "Client",
    icon: FIELD_ICONS.userAgent,
    type: "text",
    operators: TEXT_OPERATORS,
    placeholder: "python-requests",
  },
  {
    id: "botScore",
    label: "Trust score",
    icon: FIELD_ICONS.botScore,
    type: "number",
    operators: [op("lt", "is under", "gt"), op("gt", "is over", "lt")],
    placeholder: "30",
  },
  {
    id: "rate",
    label: "Amount, USD",
    icon: FIELD_ICONS.rate,
    type: "number",
    operators: [op("gt", "is over", "lt"), op("lt", "is under", "gt")],
    placeholder: "25000",
  },
]

/** The builder's chrome in rule words: conditions, not filters. */
export const RULE_LABELS: Partial<FilterLabels> = {
  showRecords: "Match actions where",
  builderEmpty: "No conditions yet",
  builderEmptyHint: "Add a condition to choose the actions this rule meets.",
  addFilter: "Add condition",
  addCondition: "Add condition",
  addToGroup: "Add condition to this group",
  groupAll: "All of the following match...",
  groupAny: "Any of the following match...",
  groupPlaceholder: "Drag conditions here",
  filtersLabel: "Conditions",
  searchFields: "Search fields...",
  incomplete: "incomplete condition",
  countAnnouncement: (count) =>
    count === 1 ? "1 condition" : `${count} conditions`,
}
