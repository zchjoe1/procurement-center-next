import { NextResponse } from "next/server"

import { prisma } from "@/lib/db"
import { PRIVATE_STEADY_CACHE } from "@/lib/http-cache"
import { LIST_LIMITS } from "@/lib/query-limits"
import { requireSession } from "@/lib/require-session"

/**
 * 标准知识库清单。
 *
 * 从 NestJS StandardsService.list 搬来，直接查 Prisma。
 * 全量 126 条一次返回，检索/筛选/排序交给前端即时做，所以这里不分页。
 */

// 标准会随维护更新，别让构建期把它固化成静态响应。
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const denied = await requireSession(request)
  if (denied) return denied
  try {
    const rows = await prisma.materialStandard.findMany({
      orderBy: [{ materialName: "asc" }, { standardNo: "asc" }, { id: "asc" }],
      take: LIST_LIMITS.standards,
      select: {
        id: true,
        standardNo: true,
        materialName: true,
        grade: true,
        category: true,
        subcategory: true,
        status: true,
        replaces: true,
        effectiveDate: true,
        updatedAt: true,
        docId: true,
        docPage: true,
        // 只回一个布尔：有没有可解析的化学成分表（决定这条标准能否用于来料自动比对）。
        // 大文本 chemComposition 本身不进列表，避免 126 条一起回 200KB。
        chemComposition: true,
      },
    })

    return NextResponse.json({
      rows: rows.map(({ chemComposition, ...rest }) => ({
        ...rest,
        hasChem: chemComposition.trim() !== "",
      })),
      total: rows.length,
    }, {
      headers: { "Cache-Control": PRIVATE_STEADY_CACHE },
    })
  } catch (error) {
    console.error("标准清单查询失败", error)
    return NextResponse.json(
      { error: "标准清单查询失败，请稍后重试" },
      { status: 502 }
    )
  }
}
