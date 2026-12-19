/** 数值格式化：null/undefined→「—」，最多两位小数，与源页 fmtNum 一致。 */
export function fmtNum(v: number | null | undefined): string {
  if (v === null || v === undefined) return "—"
  return Number(v).toLocaleString("zh-CN", { maximumFractionDigits: 2 })
}
