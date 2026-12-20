/** 供应商名称首字（按字符而非 UTF-16 码元取，避免生僻字/emoji 截半）。 */
export function supplierInitialOf(name: string): string {
  return Array.from(name.trim())[0] ?? "—"
}
