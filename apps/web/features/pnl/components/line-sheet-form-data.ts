import { OWNERS, SECTIONS, type Line } from "./data"
import { type LineFormValues } from "./form-schemas"
import { ownerOfSection } from "./inputs"

export const OWNER_OPTIONS = OWNERS.map((owner) => ({
  value: owner.id,
  label: owner.name,
}))
export const SECTION_OPTIONS = SECTIONS.map((section) => ({
  value: section.id,
  label: section.label,
}))

/** The open months, each its own field: October, November, December. */
export const FORECAST_FIELDS = ["m9", "m10", "m11"] as const

/** New Line opens on the statement's top section, as the empty grid's
 *  first line does, with the open months still to enter. */
export const NEW_DRAFT: LineFormValues = {
  label: "",
  section: "revenue",
  ownerId: ownerOfSection("revenue"),
  contra: false,
  m9: "",
  m10: "",
  m11: "",
  confidence: "medium",
}

export const draftOf = (line: Line): LineFormValues => ({
  label: line.label,
  section: line.section,
  ownerId: line.ownerId,
  contra: line.contra,
  m9: String(line.forecast[9] ?? 0),
  m10: String(line.forecast[10] ?? 0),
  m11: String(line.forecast[11] ?? 0),
  confidence: line.confidence,
})
