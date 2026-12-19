import { bridgeGet } from "./nc-bridge"

/**
 * 原材料月度出库（NC 桥 /outbound）→ 库存页 outQtyKg 的取数。
 *
 * ⛔ 编码体系：库存页 /rawmat 用 7 位品种短码（bd_defdoc.code），
 *    /outbound 用 14 位物料长码（bd_material.code）。两者的映射在
 *    bd_material.def18 → bd_defdoc.pk_defdoc（实测 2249 条）。
 *    按短码 join 覆盖率 95%（按出库量 98.7%），比按名称匹配（40%）可靠得多。
 *
 * ⛔ 失败降级：任一步异常都返回空 Map，调用方保留 outQtyKg=0（前端显示「—」），
 *    绝不能因为出库取数失败而中断库存主表同步。
 */

type CodeMapPayload = {
  columns?: string[]
  rows?: (string | number | null)[][]
}

type OutboundPayload = {
  columns?: string[]
  zh_columns?: string[]
  rows?: (string | number | null)[][]
}

/** 本月 / 上月（YYYY-MM），按 Asia/Shanghai 自然月。 */
export function outboundMonths(now = new Date()): { current: string; previous: string } {
  const y = now.getFullYear()
  const m = now.getMonth() // 0-based
  // fmt 收 0-based 月，和 Date.getMonth() 一致（别混 1-based，会算出 13 月）。
  const fmt = (yy: number, mm0: number) =>
    `${yy}-${String(mm0 + 1).padStart(2, "0")}`
  return {
    current: fmt(y, m),
    previous: m === 0 ? fmt(y - 1, 11) : fmt(y, m - 1),
  }
}

/** 短码→出库吨数。key=库存页短码，value=吨（桥出库原值即吨）。 */
export async function fetchOutboundByShortCode(
  month: string
): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  try {
    // ① 长码 → 短码映射（2249 行，桥 ~0.2s）
    const map = await bridgeGet<CodeMapPayload>(
      `/query?sql=${encodeURIComponent(
        "SELECT d.code AS short_code, c.code AS long_code " +
        "FROM bd_material c INNER JOIN bd_defdoc d ON c.def18=d.pk_defdoc"
      )}`
    )
    if (!map.rows?.length) return out
    const cols = map.columns ?? []
    const iShort = cols.indexOf("short_code")
    const iLong = cols.indexOf("long_code")
    if (iShort < 0 || iLong < 0) return out
    const shortOf = new Map<string, string>()
    for (const row of map.rows) {
      const long = String(row[iLong] ?? "").trim()
      const short = String(row[iShort] ?? "").trim()
      if (long && short && !shortOf.has(long)) shortOf.set(long, short)
    }

    // ② 该月逐物料出库（桥自带 60s 缓存）
    const data = await bridgeGet<OutboundPayload>(
      `/outbound?month=${encodeURIComponent(month)}&detail=1`
    )
    if (!data.rows?.length) return out
    const c = data.columns ?? data.zh_columns ?? []
    const iCode = c.indexOf("原材料编码")
    const iName = c.indexOf("原材料名称")
    const iQty = c.indexOf("出库数量")
    if (iCode < 0 || iQty < 0) return out
    for (const row of data.rows) {
      const long = String(row[iCode] ?? "").trim()
      const short = shortOf.get(long)
      const qty = Number(row[iQty] ?? 0)
      if (!short || !Number.isFinite(qty) || qty <= 0) continue
      // 同一短码可能对应多条长码（品种汇总），累加。
      out.set(short, (out.get(short) ?? 0) + qty)
      void iName // 名称仅用于排障，不参与 join（编码已覆盖 95%）
    }
    return out
  } catch {
    return out // 失败降级：空表，调用方 outQty 留 0
  }
}
