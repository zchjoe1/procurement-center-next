"use client"

import { useRouter } from "next/navigation"
import { useTransition } from "react"

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"

/**
 * 页面级年份筛选（采购分析）。
 *
 * ⛔ 走 URL 参数：刷新、分享链接、浏览器后退都能保持年份，不靠组件内状态。
 * ⛔ base-ui 这版 `SelectValue` 不会按 items 翻译，必须自己渲染选中项文本（踩过）。
 * ⛔ pending 用 useTransition 而非 useState：切年份是同路由改 searchParams，组件不卸载，
 *    手写 setPending(true) 没有重置路径 ⇒ trigger 永久 disabled 变灰点不动（踩过）。
 */
export function YearFilter({
  years,
  year,
}: {
  years: string[]
  year: string
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  // ⛔ 不用 useSearchParams：它是 client hook，在未包 Suspense 时会触发
  //    CSR bailout。本页只有年份这一个参数，直接拼 URL 就够。
  const handleChange = (next: string | null) => {
    if (!next) return
    startTransition(() => router.push(`/analysis/procurement?year=${next}`))
  }

  return (
    <Select value={year} onValueChange={handleChange}>
      <SelectTrigger
        aria-label="选择年份"
        className="h-8 min-w-0 border-0 bg-transparent px-1 text-xs shadow-none dark:bg-transparent dark:hover:bg-transparent sm:h-7 sm:min-w-20 sm:border sm:px-3 sm:dark:bg-input/30 sm:dark:hover:bg-input/50"
        disabled={pending}
      >
        <span>{year} 年</span>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
          <SelectGroup>
            {[...years].reverse().map((item) => (
              <SelectItem key={item} value={item}>
                {item} 年
              </SelectItem>
            ))}
          </SelectGroup>
      </SelectContent>
    </Select>
  )
}
