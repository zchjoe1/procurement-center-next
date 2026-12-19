/**
 * 上传文件的魔术字节校验（移植老项目 lib/file-signature.js）。
 *
 * 扩展名与 Content-Type 都由客户端决定，把 any.exe 改名成 合同.pdf 也能传上来，
 * 之后还会被浏览器当 PDF 打开。这里按文件头核对扩展名，对不上即拒。
 */

type Sig = { at: number; bytes?: number[]; ascii?: string; alsoAt?: number; alsoAscii?: string }

const SIGS: Record<string, Sig[]> = {
  ".pdf": [{ at: 0, ascii: "%PDF" }],
  ".jpg": [{ at: 0, bytes: [0xff, 0xd8, 0xff] }],
  ".jpeg": [{ at: 0, bytes: [0xff, 0xd8, 0xff] }],
  ".png": [{ at: 0, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] }],
  ".gif": [{ at: 0, ascii: "GIF87a" }, { at: 0, ascii: "GIF89a" }],
  ".webp": [{ at: 0, ascii: "RIFF", alsoAt: 8, alsoAscii: "WEBP" }],
  ".bmp": [{ at: 0, ascii: "BM" }],
  ".doc": [{ at: 0, bytes: [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1] }],
  ".xls": [{ at: 0, bytes: [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1] }],
  ".docx": [{ at: 0, bytes: [0x50, 0x4b, 0x03, 0x04] }, { at: 0, bytes: [0x50, 0x4b, 0x05, 0x06] }],
  ".xlsx": [{ at: 0, bytes: [0x50, 0x4b, 0x03, 0x04] }, { at: 0, bytes: [0x50, 0x4b, 0x05, 0x06] }],
  ".pptx": [{ at: 0, bytes: [0x50, 0x4b, 0x03, 0x04] }, { at: 0, bytes: [0x50, 0x4b, 0x05, 0x06] }],
  ".ofd": [{ at: 0, bytes: [0x50, 0x4b, 0x03, 0x04] }],
  ".zip": [{ at: 0, bytes: [0x50, 0x4b, 0x03, 0x04] }, { at: 0, bytes: [0x50, 0x4b, 0x05, 0x06] }],
  ".rar": [{ at: 0, ascii: "Rar!\x1a\x07" }],
  ".7z": [{ at: 0, bytes: [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c] }],
}

const PLAIN = new Set([".txt"])

function asciiAt(buf: Buffer, at: number, s: string): boolean {
  if (buf.length < at + s.length) return false
  for (let i = 0; i < s.length; i++) {
    if (buf[at + i] !== s.charCodeAt(i)) return false
  }
  return true
}

function bytesAt(buf: Buffer, at: number, arr: number[]): boolean {
  if (buf.length < at + arr.length) return false
  for (let i = 0; i < arr.length; i++) {
    if (buf[at + i] !== arr[i]) return false
  }
  return true
}

function matchOne(buf: Buffer, sig: Sig): boolean {
  const head = sig.bytes ? bytesAt(buf, sig.at, sig.bytes) : asciiAt(buf, sig.at, sig.ascii ?? "")
  if (!head) return false
  if (sig.alsoAscii) return asciiAt(buf, sig.alsoAt ?? 0, sig.alsoAscii)
  return true
}

/** 校验文件头是否与扩展名相符（ext 为小写含点，如 .pdf）。 */
export function checkFileSignature(
  buf: Buffer,
  ext: string
): { ok: boolean; message?: string } {
  const e = String(ext || "").toLowerCase()
  if (!buf || !buf.length) return { ok: false, message: "文件为空" }

  if (PLAIN.has(e)) {
    // 纯文本没有签名：只要前 8KB 里没有 NUL 就当作文本。
    const n = Math.min(buf.length, 8192)
    for (let i = 0; i < n; i++) {
      if (buf[i] === 0) {
        return { ok: false, message: "这个文件不是纯文本（内容里含二进制数据）" }
      }
    }
    return { ok: true }
  }

  const sigs = SIGS[e]
  if (!sigs) return { ok: true }
  for (const s of sigs) if (matchOne(buf, s)) return { ok: true }

  return {
    ok: false,
    message: `文件内容与扩展名「${e}」不符（像是被改了后缀），请上传原始文件`,
  }
}

export { SIGS, PLAIN }
