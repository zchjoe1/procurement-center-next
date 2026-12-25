/** 化学成分/粒度 DSL 的表题行约定：以「表N」开头、可带表题、以百分号结尾。
 *  多张表并存时靠此行切段，单表老数据（表1%）同样命中，零兼容负担。 */
export const TABLE_CAPTION = /^表\s*\d+(?:\s+[^。；;：:，,]{1,30})?\s*[％%]$/

export function isTableCaption(line: string): boolean {
  return TABLE_CAPTION.test(line.trim())
}
