import { redirect } from "next/navigation"

/** 报表中心默认落在日报；Pro Forma 已从报表中心移除。 */
export default function ScenariosPage() {
  redirect("/reports/daily")
}
