import { type ReactNode } from "react"
import {
  type FilterField,
  type FilterValueDisplayContext,
} from "@/components/reui/filters/filters-types"

import {
  ACTORS,
  ACTOR_ORDER,
  CATEGORY_LABEL,
  ENV_LABEL,
  EVENTS,
  OUTCOME_CONFIG,
  RESOURCE_TYPE_LABEL,
  REVIEW_CONFIG,
  SOURCE_LABEL,
  type ResourceType,
} from "./data"
import {
  CATEGORY_ICONS,
  FIELD_ICONS,
  RESOURCE_ICONS,
  SOURCE_ICONS,
} from "./icons"
import {
  ActorAvatar,
  ActorFace,
  CategoryFace,
  EnvironmentFace,
  FirstFacePlus,
  OutcomeFace,
  ResourceFace,
  ReviewStateFace,
  SourceFace,
} from "./value-faces"

export {
  ALL_EVENTS_VIEW_ID,
  BUILT_IN_VIEWS,
  COMPACT_OPERATORS,
  EMPTY_FILTER_QUERY,
  OPEN_DENIALS_VIEW_ID,
  activeRulesKey,
  matchesAuditFilters,
  withRule,
} from "./audit-filter-core"

/** Option rows draw the value's own face, keeping the plain label only for
 *  search and the accessible name. */
const FACE_MENU =
  "[&_[data-slot=filter-menu-icon]]:text-foreground [&_[data-slot=filter-menu-icon]+span]:sr-only"

/** Badge faces take the 32px row a select item gives them, not the 28px text row. */
const BADGE_MENU = `${FACE_MENU} [&_[role=option]]:min-h-8`

const faceValue = (face: (value: string) => ReactNode, empty: string) =>
  function FaceValue({ values }: FilterValueDisplayContext) {
    return (
      <FirstFacePlus values={values.map(String)} face={face} empty={empty} />
    )
  }

// Typed keys of the label maps, so a stored filter value narrows safely.
const keysOf = <K extends string>(record: Record<K, unknown>) =>
  Object.keys(record).filter((key): key is K => key in record)
const isKey =
  <K extends string>(record: Record<K, unknown>) =>
  (value: string): value is K =>
    value in record

const isActorId = isKey(ACTORS)
const isCategory = isKey(CATEGORY_LABEL)
const isEnvironment = isKey(ENV_LABEL)
const isOutcome = isKey(OUTCOME_CONFIG)
const isResourceType = isKey(RESOURCE_TYPE_LABEL)
const isReviewState = isKey(REVIEW_CONFIG)
const isSource = isKey(SOURCE_LABEL)

const ACTIONS = Array.from(new Set(EVENTS.map((event) => event.action))).sort()

/** Each resource name with the type its glyph comes from. */
const RESOURCE_TYPES = new Map<string, ResourceType>(
  EVENTS.map((event) => [event.resource.name, event.resource.type])
)
const RESOURCE_NAMES = Array.from(RESOURCE_TYPES.keys()).sort()

export const AUDIT_FILTER_FIELDS: FilterField[] = [
  {
    id: "actor",
    label: "Actor",
    icon: FIELD_ICONS.actor,
    type: "select",
    searchable: true,
    options: ACTOR_ORDER.map((id) => ({
      value: id,
      label: ACTORS[id].name,
      icon: <ActorAvatar actorId={id} />,
    })),
    renderValue: faceValue(
      (value) => (isActorId(value) ? <ActorFace actorId={value} /> : value),
      "anyone"
    ),
  },
  {
    id: "action",
    label: "Action",
    icon: FIELD_ICONS.action,
    type: "select",
    searchable: true,
    className: FACE_MENU,
    options: ACTIONS.map((action) => ({
      value: action,
      label: action,
      icon: (
        <span aria-hidden="true" className="text-xs">
          {action}
        </span>
      ),
    })),
    renderValue: faceValue(
      (value) => <span className="truncate text-xs">{value}</span>,
      "any action"
    ),
  },
  {
    id: "category",
    label: "Category",
    icon: FIELD_ICONS.category,
    type: "select",
    options: keysOf(CATEGORY_LABEL).map((category) => ({
      value: category,
      label: CATEGORY_LABEL[category],
      icon: CATEGORY_ICONS[category],
    })),
    renderValue: faceValue(
      (value) =>
        isCategory(value) ? <CategoryFace category={value} /> : value,
      "any category"
    ),
  },
  {
    id: "resource",
    label: "Record",
    icon: FIELD_ICONS.resource,
    type: "select",
    searchable: true,
    options: RESOURCE_NAMES.map((name) => ({
      value: name,
      label: name,
      icon: RESOURCE_ICONS[RESOURCE_TYPES.get(name) ?? "gl"],
    })),
    renderValue: faceValue(
      (value) => (
        <ResourceFace
          resource={{
            type: RESOURCE_TYPES.get(value) ?? "gl",
            name: value,
            id: "",
          }}
          showId={false}
        />
      ),
      "any record"
    ),
  },
  {
    id: "resourceType",
    label: "Record Type",
    icon: FIELD_ICONS.resourceType,
    type: "select",
    options: keysOf(RESOURCE_TYPE_LABEL).map((type) => ({
      value: type,
      label: RESOURCE_TYPE_LABEL[type],
      icon: RESOURCE_ICONS[type],
    })),
    renderValue: faceValue(
      (value) => (isResourceType(value) ? RESOURCE_TYPE_LABEL[value] : value),
      "any type"
    ),
  },
  {
    id: "environment",
    label: "Entity",
    icon: FIELD_ICONS.environment,
    type: "select",
    className: BADGE_MENU,
    options: keysOf(ENV_LABEL).map((environment) => ({
      value: environment,
      label: ENV_LABEL[environment],
      icon: (
        <span aria-hidden="true">
          <EnvironmentFace environment={environment} />
        </span>
      ),
    })),
    renderValue: faceValue(
      (value) =>
        isEnvironment(value) ? <EnvironmentFace environment={value} /> : value,
      "any entity"
    ),
  },
  {
    id: "source",
    label: "Source",
    icon: FIELD_ICONS.source,
    type: "select",
    options: keysOf(SOURCE_LABEL).map((source) => ({
      value: source,
      label: SOURCE_LABEL[source],
      icon: SOURCE_ICONS[source],
    })),
    renderValue: faceValue(
      (value) => (isSource(value) ? <SourceFace source={value} /> : value),
      "any source"
    ),
  },
  {
    id: "outcome",
    label: "Outcome",
    icon: FIELD_ICONS.outcome,
    type: "select",
    className: BADGE_MENU,
    options: keysOf(OUTCOME_CONFIG).map((outcome) => ({
      value: outcome,
      label: OUTCOME_CONFIG[outcome].label,
      icon: (
        <span aria-hidden="true">
          <OutcomeFace outcome={outcome} />
        </span>
      ),
    })),
    renderValue: faceValue(
      (value) => (isOutcome(value) ? <OutcomeFace outcome={value} /> : value),
      "any outcome"
    ),
  },
  {
    id: "ip",
    label: "IP Address",
    icon: FIELD_ICONS.ip,
    type: "text",
    placeholder: "203.0.113.",
    operators: [
      { value: "contains", label: "contains" },
      { value: "starts_with", label: "starts with" },
      { value: "is", label: "is" },
    ],
  },
  {
    id: "review",
    label: "Review",
    icon: FIELD_ICONS.review,
    type: "select",
    className: BADGE_MENU,
    options: keysOf(REVIEW_CONFIG).map((state) => ({
      value: state,
      label: REVIEW_CONFIG[state].label,
      icon: (
        <span aria-hidden="true">
          <ReviewStateFace state={state} />
        </span>
      ),
    })),
    renderValue: faceValue(
      (value) =>
        isReviewState(value) ? <ReviewStateFace state={value} /> : value,
      "any state"
    ),
  },
]

