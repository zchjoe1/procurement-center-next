import { redirect } from "next/navigation"

// A section has no page of its own; its address opens the first page in it.
export default function PlanPage() {
  redirect("/analysis/procurement")
}
