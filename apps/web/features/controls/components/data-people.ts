import { USER } from "@/components/app-shell/data"

// ── People ──

export type PersonId = "mira" | "james" | "anika" | "priya" | "dev" | "tomas"

type Person = {
  id: PersonId
  name: string
  role: string
  /** A portrait URL; the initials show only while it loads. */
  avatar: string
}

const portrait = (id: string) =>
  `https://images.unsplash.com/photo-${id}?w=96&h=96&dpr=2&q=80`

/** Margin's team under the names, roles and portraits Transactions and the
 *  P&L give them. Mira Stone is the shell's signed-in account. Every person
 *  wears a portrait (2026-11-16, the developer's request on Transactions):
 *  Dev Malik and Tomas Lind wear the ones they got there that day. */
export const PEOPLE: Person[] = [
  {
    id: "mira",
    name: USER.name,
    avatar: USER.avatar,
    role: "Head of finance",
  },
  {
    id: "james",
    name: "James Whitaker",
    avatar: portrait("1519699047748-de8e457a634e"),
    role: "Controller",
  },
  {
    id: "anika",
    name: "Anika Rao",
    avatar: portrait("1485893086445-ed75865251e0"),
    role: "FP&A analyst",
  },
  {
    id: "priya",
    name: "Priya Shah",
    avatar: portrait("1584308972272-9e4e7685e80f"),
    role: "Revenue operations lead",
  },
  {
    id: "dev",
    name: "Dev Malik",
    avatar: portrait("1544723795-3fb6469f5b39"),
    role: "Platform lead",
  },
  {
    id: "tomas",
    name: "Tomas Lind",
    avatar: portrait("1568602471122-7832951cc4c5"),
    role: "Support lead",
  },
]

export const PERSON_BY_ID = Object.fromEntries(
  PEOPLE.map((person) => [person.id, person])
) as Record<PersonId, Person>

/** Who is signed in: every write in the demo is theirs. */
export const CURRENT_USER: PersonId = "mira"
