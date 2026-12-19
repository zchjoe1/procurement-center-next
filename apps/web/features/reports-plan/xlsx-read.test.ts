// @vitest-environment node
import { deflateRawSync } from "node:zlib"

import { describe, expect, it } from "vitest"

import { buildXlsxBytes } from "./xlsx-export"
import {
  listXlsxSheetNames,
  readXlsxSheetRows,
  XlsxReadError,
} from "./xlsx-read"

/** 极简 zip 写入（store/deflate 可选），仅测试本模块对真实 xlsx 结构的读取。 */
function makeZip(files: { name: string; data: string; deflate?: boolean }[]): Uint8Array {
  const locals: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8")
    const raw = Buffer.from(file.data, "utf8")
    const comp = file.deflate ? deflateRawSync(raw) : raw
    const method = file.deflate ? 8 : 0
    const local = Buffer.alloc(30 + name.length)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt32LE(0, 14)
    local.writeUInt32LE(comp.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    name.copy(local, 30)
    locals.push(local, comp)
    const cd = Buffer.alloc(46 + name.length)
    cd.writeUInt32LE(0x02014b50, 0)
    cd.writeUInt16LE(20, 4)
    cd.writeUInt16LE(20, 6)
    cd.writeUInt16LE(0, 8)
    cd.writeUInt16LE(method, 10)
    cd.writeUInt32LE(0, 16)
    cd.writeUInt32LE(comp.length, 20)
    cd.writeUInt32LE(raw.length, 24)
    cd.writeUInt16LE(name.length, 28)
    cd.writeUInt32LE(offset, 42)
    name.copy(cd, 46)
    central.push(cd)
    offset += local.length + comp.length
  }
  const cdBuf = Buffer.concat(central)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(files.length, 8)
  eocd.writeUInt16LE(files.length, 10)
  eocd.writeUInt32LE(cdBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, cdBuf, eocd])
}

const RELS = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`

function sharedWorkbook() {
  return makeZip([
    {
      name: "xl/workbook.xml",
      data: `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="地区分布量  " sheetId="1" r:id="rId2"/></sheets></workbook>`,
      deflate: true,
    },
    { name: "xl/_rels/workbook.xml.rels", data: RELS, deflate: true },
    {
      name: "xl/sharedStrings.xml",
      data: `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>片区</t></si><si><r><t>普通</t></r><r><t>焊条</t></r></si><si><t>&amp;合计</t></si></sst>`,
      deflate: true,
    },
    {
      name: "xl/worksheets/sheet2.xml",
      data: `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="2"><c r="A2" t="s"><v>0</v></c><c r="B2" t="s"><v>1</v></c><c r="C2" t="s"><v>2</v></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>合计</t></is></c><c r="B3"><f>SUM(B2)</f><v>123.45</v></c><c r="C3" t="str"><v>文本结果</v></c></row></sheetData></worksheet>`,
      deflate: true,
    },
  ])
}

describe("xlsx-read 最小读取器", () => {
  it("读取 buildXlsxBytes 生成的 store 方式 xlsx（inlineStr/数值/公式缓存）", () => {
    const bytes = buildXlsxBytes([
      {
        name: "地区分布量",
        rows: [
          ["片区", "合计"],
          ["普通", 28838],
          ["低氢", 47000],
          ["合计", { f: "SUM(B2:B3)", v: 75838 }],
        ],
      },
      { name: "其他表", rows: [["x"]] },
    ])
    expect(listXlsxSheetNames(bytes)).toEqual(["地区分布量", "其他表"])
    const rows = readXlsxSheetRows(bytes, "地区分布量")
    expect(rows[0]).toEqual(["片区", "合计"])
    expect(rows[1]).toEqual(["普通", 28838])
    expect(rows[3]).toEqual(["合计", 75838])
  })

  it("支持 deflate、sheet 名 trim、sharedStrings 富文本、inlineStr、字符串结果与公式缓存值", () => {
    const bytes = sharedWorkbook()
    const rows = readXlsxSheetRows(bytes, "地区分布量")
    expect(rows[1]).toEqual(["片区", "普通焊条", "&合计"])
    expect(rows[2]).toEqual(["合计", 123.45, "文本结果"])
  })

  it("缺少目标工作表、非 zip、.xls 文件都抛 XlsxReadError", () => {
    const bytes = buildXlsxBytes([{ name: "别的表", rows: [["x"]] }])
    expect(() => readXlsxSheetRows(bytes, "地区分布量")).toThrow(XlsxReadError)
    expect(() => readXlsxSheetRows(bytes, "地区分布量")).toThrow(/没有找到「地区分布量」/)
    expect(() => readXlsxSheetRows(new Uint8Array([1, 2, 3]), "地区分布量")).toThrow(XlsxReadError)
    expect(() => readXlsxSheetRows(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]), "地区分布量")).toThrow(
      /\.xls/
    )
  })

  it("拒绝 zip 路径穿越条目", () => {
    const bytes = makeZip([
      {
        name: "xl/workbook.xml",
        data: `<workbook><sheets><sheet name="地区分布量" sheetId="1" r:id="rId2"/></sheets></workbook>`,
      },
      { name: "xl/_rels/workbook.xml.rels", data: RELS },
      { name: "../evil.txt", data: "bad" },
    ])
    expect(() => readXlsxSheetRows(bytes, "地区分布量")).toThrow(/路径不合法/)
  })
})
