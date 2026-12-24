import { deflateRawSync } from "node:zlib"
import { existsSync, readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import { parseDocxStandard, readZipEntry } from "./docx-parse"

/** 构造最小 docx zip（含 word/document.xml），用于确定性单测。 */
function makeDocx(xml: string, method: 0 | 8 = 8): Buffer {
  const name = Buffer.from("word/document.xml", "utf8")
  const raw = Buffer.from(xml, "utf8")
  const data = method === 8 ? deflateRawSync(raw) : raw
  const crc = crc32(raw)
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(20, 4)
  local.writeUInt16LE(method, 8)
  local.writeUInt32LE(crc, 14)
  local.writeUInt32LE(data.length, 18)
  local.writeUInt32LE(raw.length, 22)
  local.writeUInt16LE(name.length, 26)
  const cd = Buffer.alloc(46)
  cd.writeUInt32LE(0x02014b50, 0)
  cd.writeUInt16LE(20, 4)
  cd.writeUInt16LE(20, 6)
  cd.writeUInt16LE(method, 10)
  cd.writeUInt32LE(crc, 16)
  cd.writeUInt32LE(data.length, 20)
  cd.writeUInt32LE(raw.length, 24)
  cd.writeUInt16LE(name.length, 28)
  cd.writeUInt32LE(0, 42)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(1, 8)
  eocd.writeUInt16LE(1, 10)
  eocd.writeUInt32LE(cd.length, 12)
  eocd.writeUInt32LE(local.length + name.length + data.length, 16)
  return Buffer.concat([local, name, data, cd, name, eocd])
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (const b of buf) {
    c ^= b
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0)
  }
  return (c ^ 0xffffffff) >>> 0
}

const SAMPLE_XML = `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p><w:r><w:t>Q/DGS B 601-2026</w:t></w:r></w:p>
<w:p><w:r><w:t>代替 Q/DGS B 601-2025</w:t></w:r></w:p>
<w:p><w:r><w:t>焊接用钢盘条（焊条部分）</w:t></w:r></w:p>
<w:p><w:r><w:t>本标准适用于焊条部分的碳钢、低合金钢焊接用钢盘条。</w:t></w:r></w:p>
<w:tbl>
  <w:tr><w:tc><w:p><w:r><w:t>牌号</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>C</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>O</w:t></w:r></w:p></w:tc></w:tr>
  <w:tr><w:tc><w:p><w:r><w:t>H08A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>0.10</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>—</w:t></w:r></w:p></w:tc></w:tr>
  <w:tr><w:tc><w:p><w:r><w:t>H08B</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>0.10</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>0.008</w:t></w:r></w:p></w:tc></w:tr>
</w:tbl>
<w:tbl>
  <w:tr><w:tc><w:p><w:r><w:t>牌号</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Mo</w:t></w:r></w:p></w:tc></w:tr>
  <w:tr><w:tc><w:p><w:r><w:t>H08GX（H4）</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>0.050</w:t></w:r></w:p></w:tc></w:tr>
</w:tbl>
<w:tbl>
  <w:tr><w:tc><w:p><w:r><w:t>公称直径</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>允许偏差</w:t></w:r></w:p></w:tc></w:tr>
  <w:tr><w:tc><w:p><w:r><w:t>5.5</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>±0.4</w:t></w:r></w:p></w:tc></w:tr>
</w:tbl>
</w:body></w:document>`

describe("docx-parse", () => {
  it.each([0, 8] as const)("解 zip 并逐表还原（method=%i）", (method) => {
    const docx = makeDocx(SAMPLE_XML, method)
    expect(readZipEntry(docx, "word/document.xml")).toContain("Q/DGS B 601-2026")
    const f = parseDocxStandard(docx)
    expect(f).not.toBeNull()
    expect(f!.standard_no).toBe("Q/DGS B 601-2026")
    expect(f!.replaces).toBe("Q/DGS B 601-2025")
    expect(f!.material_name).toBe("焊接用钢盘条（焊条部分）")
    expect(f!.applicable_scope).toContain("碳钢、低合金钢")
    expect(f!.chem_composition).toBe(
      [
        "表1%",
        "牌号 C O",
        "H08A 0.10 —",
        "H08B 0.10 0.008",
        "表2%",
        "牌号 Mo",
        "H08GX（H4） 0.050",
      ].join("\n")
    )
    expect(f!.dimension).toBe("5.5 ±0.4")
  })

  it("无成分表或无法解压时返回 null", () => {
    expect(parseDocxStandard(Buffer.from("not a zip"))).toBeNull()
    expect(parseDocxStandard(makeDocx("<w:body><w:p>无表格</w:p></w:body>"))).toBeNull()
  })

  it("安全防护：超限 ZIP 炸弹 / 截断载荷 / 越界数字实体 / 嵌套表格", () => {
    // 1) ZIP 炸弹：解压后 > 20MB 必须返回 null 而不是 OOM
    const huge = "A".repeat(21 * 1024 * 1024)
    const bomb = makeDocx(huge, 8)
    expect(bomb.length).toBeLessThan(1024 * 1024)
    expect(readZipEntry(bomb, "word/document.xml")).toBeNull()
    // 即便伪造 central directory 的 uncompSize 为小值，inflateRawSync maxOutputLength 也能拦住
    const spoofed = Buffer.from(bomb)
    const cdSig = spoofed.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]))
    spoofed.writeUInt32LE(100, cdSig + 24)
    expect(readZipEntry(spoofed, "word/document.xml")).toBeNull()

    // 2) 截断的 zip 载荷（dataStart + compSize 越界）返回 null
    const normal = makeDocx(SAMPLE_XML, 8)
    const trunc = Buffer.from(normal)
    const normalCd = trunc.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]))
    trunc.writeUInt32LE(trunc.length + 9999, normalCd + 20)
    expect(readZipEntry(trunc, "word/document.xml")).toBeNull()

    // 3) 越界数字实体（如 &#x110000; / &#9999999;）不抛 RangeError
    const xmlWithBadEntity = SAMPLE_XML.replace("H08A", "H08A&#x110000;&#9999999;")
    const parsedEntity = parseDocxStandard(makeDocx(xmlWithBadEntity, 8))
    expect(parsedEntity).not.toBeNull()
    expect(parsedEntity!.chem_composition).toContain("H08A")

    // 4) 嵌套 <w:tbl> 不提前截断外层成分表
    const xmlWithNestedTbl = SAMPLE_XML.replace(
      "<w:t>0.10</w:t>",
      "<w:t>0.10</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t></w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:p><w:r><w:t></w:t>"
    )
    const parsedNested = parseDocxStandard(makeDocx(xmlWithNestedTbl, 8))
    expect(parsedNested).not.toBeNull()
    expect(parsedNested!.chem_composition).toContain("H08A 0.10 —")
    expect(parsedNested!.chem_composition).toContain("H08B 0.10 0.008")
  })

  // 本地实测：DOCX_FIXTURE_PATH 指向真实标准原件时核对完整解析结果
  const fixture = process.env.DOCX_FIXTURE_PATH
  it("真实盘条 docx 原件完整还原 4 表 14 牌号", () => {
    if (!fixture || !existsSync(fixture)) return
    const f = parseDocxStandard(readFileSync(fixture))
    expect(f).not.toBeNull()
    expect(f!.standard_no).toBe("Q/DGS B 601-2026")
    expect(f!.replaces).toBe("Q/DGS B 601-2025")
    expect(f!.chem_composition).toContain("H04GX 0.055")
    expect(f!.chem_composition).toContain("H08B 0.10")
    expect(f!.chem_composition).toContain("H08B(YT)")
    expect(f!.chem_composition).toContain("H08GX（H6）")
    expect(f!.chem_composition.split("\n").filter((l) => /^表\d+%/.test(l)).length).toBe(3)
    expect(f!.chem_composition.split("\n").filter((l) => /^(H\d|H08GX)/.test(l)).length).toBe(14)
    expect(f!.dimension).toContain("5.5 ±0.4")
    expect(f!.dimension).toContain("6.5 ±0.5")
  })
})
