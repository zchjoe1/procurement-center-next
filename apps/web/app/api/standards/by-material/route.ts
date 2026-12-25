import { NextResponse, type NextRequest } from "next/server"

import { prisma } from "@/lib/db"
import { PRIVATE_STEADY_CACHE } from "@/lib/http-cache"
import { requireSession } from "@/lib/require-session"

/**
 * 按物料名找标准（质量明细页「参照标准」用）。
 *
 * 老系统是精确匹配，镁砂这类带了规格后缀的物料对不上。这里先精确，再退化到
 * 「去掉牌号/规格后包含」的模糊匹配，返回命中条数与第一条，足够页面展示。
 */

export const dynamic = "force-dynamic"

const CACHE_HEADERS = { "Cache-Control": PRIVATE_STEADY_CACHE } as const

export async function GET(request: NextRequest) {
  const denied = await requireSession(request)
  if (denied) return denied
  const raw = String(new URL(request.url).searchParams.get("material") ?? "").trim()

  try {
    if (!raw) return NextResponse.json({ rows: [], exact: true }, { headers: CACHE_HEADERS })

    const exact = await prisma.materialStandard.findMany({
      where: { materialName: raw, status: "active" },
      select: { id: true, materialName: true, grade: true, standardNo: true },
    })
    if (exact.length) {
      return NextResponse.json({ rows: exact, exact: true }, { headers: CACHE_HEADERS })
    }

    // 去掉括号规格与牌号后缀，取中文核心词再匹配
    const core = raw
      .replace(/[（(][^）)]*[）)]/g, "")
      .replace(/[A-Za-z0-9\s./-]+$/g, "")
      .trim()
    const key = core || raw
    const rows = await prisma.materialStandard.findMany({
      where: {
        status: "active",
        OR: [
          { materialName: { contains: key } },
          { materialName: { contains: raw } },
          { grade: { contains: raw } },
        ],
      },
      select: { id: true, materialName: true, grade: true, standardNo: true },
      take: 5,
    })
    return NextResponse.json({ rows, exact: false }, { headers: CACHE_HEADERS })
  } catch (error) {
    console.error("按物料查标准失败", error)
    return NextResponse.json(
      { error: "标准查询失败，请稍后重试" },
      { status: 502 }
    )
  }
}
