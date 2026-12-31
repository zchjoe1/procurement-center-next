import { prisma } from "@/lib/db"
import { NAV_ITEMS } from "@/components/app-shell/data"

export type SearchItem = {
  id: string
  title: string
  subtitle: string
  href: string
  /** 实体聚合页入口用；普通结果留空，不影响既有消费方。 */
  kind?: "material" | "supplier"
}

export type SearchGroup = {
  key: string
  label: string
  items: SearchItem[]
}

const PER_GROUP = 5

// 全局搜索的结果缓存：60s 内同一关键词直接复用结果；按「角色 + NC 工号 + 关键词」分键，
// 管理员可见的页面组与各人台账分权结果互不串用。quality_tests 已改走 entrust_no 前缀索引查询。
const SEARCH_CACHE_TTL_MS = 60_000
const SEARCH_CACHE_MAX = 200
const searchCache = new Map<string, { at: number; groups: SearchGroup[] }>()

/** 测试与数据维护用：清空进程内搜索缓存。 */
export function clearSearchCache() {
  searchCache.clear()
}

function cached(key: string): SearchGroup[] | null {
  const hit = searchCache.get(key)
  if (!hit) return null
  if (Date.now() - hit.at >= SEARCH_CACHE_TTL_MS) {
    searchCache.delete(key)
    return null
  }
  return hit.groups
}

function remember(key: string, groups: SearchGroup[]) {
  searchCache.set(key, { at: Date.now(), groups })
  if (searchCache.size > SEARCH_CACHE_MAX) {
    const oldest = [...searchCache.entries()].sort((a, b) => a[1].at - b[1].at)[0]
    if (oldest) searchCache.delete(oldest[0])
  }
}

function includes(value: string | undefined | null, q: string) {
  return (value ?? "").toLowerCase().includes(q)
}

function short(value: string | undefined | null, max = 48) {
  const text = (value ?? "").replace(/\s+/g, " ").trim()
  return text.length > max ? `${text.slice(0, max)}…` : text
}

/**
 * 构造前缀的左闭右开字典序上界 `[prefix, next)`。
 *
 * SQLite 的 `LIKE 'x%'` 默认 ASCII 大小写不敏感，无法走 BINARY B-tree 索引
 * （Prisma `startsWith` 在 SQLite 下会生成 `LIKE ?`，在 23 万行 quality_tests 上仍全表扫描）。
 * 改用 `gte / lt` 范围条件后，SQLite 会直接走 `quality_tests(entrust_no)` 索引。
 */
function prefixRange(prefix: string): { gte: string; lt?: string } {
  const cps = Array.from(prefix)
  for (let i = cps.length - 1; i >= 0; i--) {
    const code = cps[i].codePointAt(0)!
    if (code < 0x10ffff) {
      // 跳过 UTF-16 代理区间（0xD800..0xDFFF），确保仍是合法 Unicode 标量值
      const next = code === 0xd7ff ? 0xe000 : code + 1
      return {
        gte: prefix,
        lt: cps.slice(0, i).join("") + String.fromCodePoint(next),
      }
    }
  }
  return { gte: prefix }
}

function entrustNoPrefixWhere(qParam: string) {
  const upper = qParam.toUpperCase()
  if (upper === qParam) {
    return { entrustNo: prefixRange(qParam) }
  }
  // LIMS 委托号多为大写前缀（如 A68009）；同时覆盖原样与全大写两个索引范围，
  // SQLite 走 MULTI-INDEX OR，兼顾小写输入且不退化为全表扫描。
  return {
    OR: [
      { entrustNo: prefixRange(qParam) },
      { entrustNo: prefixRange(upper) },
    ],
  }
}

/**
 * 全局搜索：按业务域分组返回可跳转的结果（每组最多 5 条）。
 * 数据全部来自本地库；页面入口来自导航配置（adminOnly 仅管理员可见）。
 * 查询统一用 Prisma 参数化条件（不接受任何拼接 SQL）；quality_tests 按委托号前缀走索引，避免 23 万行全表扫描。
 */
export async function searchAll(
  input: string,
  opts: { isAdmin: boolean; ncPerson?: string }
): Promise<SearchGroup[]> {
  const raw = input.trim()
  // 单字符过于宽泛，还会无谓触发 7 张表的全表 LIKE；直接不查库。
  if (raw.length < 2) return []
  // 台账按工号分权：缓存键必须包含 ncPerson，防止不同工号或未绑工号用户串数据。
  const person = String(opts.ncPerson ?? "").trim()
  const cacheKey = `${opts.isAdmin ? "admin" : "user"}\0${person}\0${raw}`
  const hit = cached(cacheKey)
  if (hit) return hit
  const q = raw.toLowerCase()
  const qParam = raw.slice(0, 60)
  const groups: SearchGroup[] = []

  const pages = NAV_ITEMS.filter(
    (item) =>
      (!item.adminOnly || opts.isAdmin) &&
      (includes(item.title, q) || includes(item.description, q))
  ).slice(0, PER_GROUP)
  if (pages.length) {
    groups.push({
      key: "pages",
      label: "页面",
      items: pages.map((item) => ({
        id: `page:${item.href}`,
        title: item.title,
        subtitle: item.description,
        href: item.href,
      })),
    })
  }

  const [suppliers, items, standards, contracts, invoices, tests, visits] = await Promise.all([
    prisma.supplier.findMany({
      where: {
        OR: [
          { name: { contains: qParam } },
          { materials: { contains: qParam } },
          { contact: { contains: qParam } },
        ],
      },
      select: { id: true, name: true, category: true, status: true, materials: true },
      take: PER_GROUP,
    }),
    prisma.inventoryItem.findMany({
      where: {
        OR: [{ name: { contains: qParam } }, { code: { contains: qParam } }, { spec: { contains: qParam } }],
      },
      select: { id: true, kind: true, code: true, name: true, spec: true },
      take: PER_GROUP,
    }),
    prisma.materialStandard.findMany({
      where: {
        OR: [
          { materialName: { contains: qParam } },
          { standardNo: { contains: qParam } },
          { grade: { contains: qParam } },
        ],
      },
      select: { id: true, materialName: true, grade: true, standardNo: true },
      take: PER_GROUP,
    }),
    // 台账合同/发票严格遵循按 NC 工号分权（与 lib/ledger-service.ts 一致）：
    // 未绑定 NC 工号时不查台账，已绑定时仅查本人制单合同与经办发票。
    person
      ? prisma.ledgerContract.findMany({
          where: {
            AND: [
              {
                OR: [
                  { makerCode: person },
                  { makerName: person },
                  { makerPk: person },
                ],
              },
              {
                OR: [
                  { billcode: { contains: qParam } },
                  { name: { contains: qParam } },
                  { vendorName: { contains: qParam } },
                ],
              },
            ],
          },
          select: { pk: true, billcode: true, name: true, vendorName: true },
          take: PER_GROUP,
        })
      : Promise.resolve([]),
    person
      ? prisma.ledgerInvoice.findMany({
          where: {
            AND: [
              {
                OR: [
                  { bizCode: person },
                  { bizName: person },
                  { bizPk: person },
                ],
              },
              {
                OR: [
                  { billcode: { contains: qParam } },
                  { supplierName: { contains: qParam } },
                ],
              },
            ],
          },
          select: { pk: true, billcode: true, supplierName: true, bizName: true },
          take: PER_GROUP,
        })
      : Promise.resolve([]),
    prisma.qualityTest.findMany({
      where: {
        staleAt: null,
        ...entrustNoPrefixWhere(qParam),
      },
      select: { id: true, entrustNo: true, sampleName: true, month: true },
      orderBy: { id: "desc" },
      take: PER_GROUP * 2,
    }),
    prisma.supplierVisit.findMany({
      where: {
        OR: [{ title: { contains: qParam } }, { supplier: { contains: qParam } }],
      },
      select: { id: true, title: true, supplier: true, visitDate: true },
      orderBy: { id: "desc" },
      take: PER_GROUP,
    }),
  ])

  if (suppliers.length) {
    groups.push({
      key: "suppliers",
      label: "供应商",
      items: suppliers.map((s) => ({
        id: `supplier:${s.id}`,
        title: s.name,
        subtitle: [s.category ? `${s.category}级` : "", s.status, short(s.materials, 36)]
          .filter(Boolean)
          .join(" · "),
        href: `/ledger/suppliers?q=${encodeURIComponent(s.name)}`,
      })),
    })
  }

  if (items.length) {
    groups.push({
      key: "inventory",
      label: "库存物料",
      items: items.map((it) => ({
        id: `inventory:${it.id}`,
        title: it.name || it.code,
        subtitle: [it.kind === "raw" ? "原材料" : "产品", it.spec, it.code].filter(Boolean).join(" · "),
        href: `/entity/material/${encodeURIComponent(it.id)}`,
        kind: "material",
      })),
    })
  }

  if (standards.length) {
    groups.push({
      key: "standards",
      label: "标准",
      items: standards.map((s) => ({
        id: `standard:${s.id}`,
        title: [s.materialName, s.grade].filter(Boolean).join(" "),
        subtitle: s.standardNo || "标准知识库",
        href: `/ledger/standards/${s.id}`,
      })),
    })
  }

  if (contracts.length) {
    groups.push({
      key: "contracts",
      label: "采购合同",
      items: contracts.map((c) => ({
        id: `contract:${c.pk}`,
        title: c.name || c.billcode || c.pk,
        subtitle: [c.billcode, c.vendorName].filter(Boolean).join(" · "),
        href: `/ledger/records?type=contract&q=${encodeURIComponent(raw)}`,
      })),
    })
  }

  if (invoices.length) {
    groups.push({
      key: "invoices",
      label: "采购发票",
      items: invoices.map((c) => ({
        id: `invoice:${c.pk}`,
        title: c.billcode || c.pk,
        subtitle: [c.supplierName, c.bizName].filter(Boolean).join(" · "),
        href: `/ledger/records?type=invoice&q=${encodeURIComponent(raw)}`,
      })),
    })
  }

  if (tests.length) {
    const seen = new Set<string>()
    const unique = tests.filter((t) => {
      if (seen.has(t.entrustNo)) return false
      seen.add(t.entrustNo)
      return true
    })
    groups.push({
      key: "quality",
      label: "质量检测",
      items: unique.slice(0, PER_GROUP).map((t) => ({
        id: `quality:${t.id}`,
        title: t.entrustNo,
        subtitle: [t.sampleName, t.month].filter(Boolean).join(" · "),
        href: `/analysis/quality/entrust/${encodeURIComponent(t.entrustNo)}`,
      })),
    })
  }

  if (visits.length) {
    groups.push({
      key: "visits",
      label: "考察报告",
      items: visits.map((v) => ({
        id: `visit:${v.id}`,
        title: v.title || `考察报告 #${v.id}`,
        subtitle: [v.supplier, v.visitDate].filter(Boolean).join(" · "),
        href: `/ledger/suppliers/visits/${v.id}`,
      })),
    })
  }

  remember(cacheKey, groups)
  return groups
}
