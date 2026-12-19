/**
 * 单位口径。
 *
 * 新后端**只存整数**：
 * - 数量 → kg（吨 × 1000）。SQLite 没有定点小数类型，浮点存「吨」会在累加
 *   与比较里攒出 0.30000000000000004 这类误差，而安全库存判定就是大小比较。
 * - 金额 → 分。
 *
 * 换算只许发生在展示层（前端）或「进库 / 出库」边界（api），中间层一律
 * 传整数。前端拿到 kg 后用 `kgToTons()` 转成吨再显示。
 */

export const KG_PER_TON = 1000

/** kg → 吨，按 `digits` 位小数四舍五入。默认 1 位，与页面既有显示一致。 */
export function kgToTons(kg: number, digits = 1): number {
  const factor = 10 ** digits
  return Math.round((kg / KG_PER_TON) * factor) / factor
}

/** kg → 可读吨数文本，带千分位。`null` / `undefined` 返回 "—"（不写单位）。 */
export function formatKgAsTons(
  kg: number | null | undefined,
  digits = 1
): string {
  if (kg === null || kg === undefined || !Number.isFinite(kg)) return "—"
  return kgToTons(kg, digits).toLocaleString("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  })
}
