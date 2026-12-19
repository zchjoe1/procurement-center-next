import { Badge } from "@/components/reui/badge"

/**
 * 分级徽章：全站唯一一处映射。A/B/C 用 globals.css 的 --category-a/b/c，
 * 底色 color-mix 12%、边框 25%、字色取变量本身；未分级别用 outline。
 * 映射固定，不随排序或筛选变。表格、抽屉、供应商构成都用它，避免同页两套颜色。
 */
const GRADE_VAR: Record<string, string> = {
  A级: "--category-a",
  B级: "--category-b",
  C级: "--category-c",
}

export function GradeBadge({ grade }: { grade: string }) {
  const label = grade && grade !== "—" ? grade : "未分级"
  const colorVar = GRADE_VAR[grade]
  if (!colorVar) return <Badge variant="outline">{label}</Badge>
  return (
    <Badge
      variant="outline"
      style={{
        color: `var(${colorVar})`,
        backgroundColor: `color-mix(in oklab, var(${colorVar}) 12%, transparent)`,
        borderColor: `color-mix(in oklab, var(${colorVar}) 25%, transparent)`,
      }}
    >
      {label}
    </Badge>
  )
}
