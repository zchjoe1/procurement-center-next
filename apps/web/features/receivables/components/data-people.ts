import { USER } from "@/components/app-shell/data"

import { type OwnerId, type Person } from "./data-types"

export const portrait = (photo: string) =>
  `https://images.unsplash.com/photo-${photo}?w=96&h=96&dpr=2&q=80`

/** Margin's team, under the names, roles and portraits the P&L's owners give
 *  them; Mira Stone is the shell's signed-in account. Each name and role fits
 *  the Owner column's line, and no owner shares a face with a buyer here: the
 *  Dashboard gives Leo Garza's portrait to Leo Grant and Elena Cruz's to Sana
 *  Qureshi, both buyers on this page, so Tomas Lind is the third owner. He
 *  had no portrait until 2026-11-16, when the P&L gave him one nobody else
 *  wears. */

export const OWNERS: Record<OwnerId, Person> = {
  anika: {
    name: "Anika Rao",
    avatar: portrait("1485893086445-ed75865251e0"),
    role: "FP&A analyst",
    presence: "away",
  },
  mira: {
    name: USER.name,
    avatar: USER.avatar,
    role: "Head of finance",
    presence: "online",
  },
  tomas: {
    name: "Tomas Lind",
    avatar: portrait("1568602471122-7832951cc4c5"),
    role: "Support lead",
    presence: "offline",
  },
}
