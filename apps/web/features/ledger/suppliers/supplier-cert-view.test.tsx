import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { CertRow, SupplierCertData } from "@/lib/supplier-certs"

import { SupplierCertView } from "./supplier-cert-view"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}))

const rows: CertRow[] = [
  {
    id: 1, supplierId: 101, supplier: "自贡市银鑫化工有限责任公司",
    filename: "suppliers/101/license.pdf", type: "营业执照", name: "营业执照副本",
    certNo: "91510300MA12345X", issuedDate: "2024-01-01", expiryDate: "2027-01-01",
    daysLeft: 300, status: "valid", designated: "定点",
  },
  {
    id: 2, supplierId: 202, supplier: "湖南建湾铁合金贸易有限责任公司",
    filename: "suppliers/202/iso.pdf", type: "ISO9001", name: "质量管理体系认证",
    certNo: "FM 70107", issuedDate: "2023-01-01", expiryDate: "2026-01-01",
    daysLeft: -30, status: "expired", designated: "非定点",
  },
  {
    id: 3, supplierId: 303, supplier: "衡山县湘衡高岭土有限责任公司",
    filename: "", type: "安全生产许可证", name: "安全生产许可证",
    certNo: null, issuedDate: "2024-05-01", expiryDate: "2027-01-10",
    daysLeft: 20, status: "due", designated: "定点",
  },
  {
    id: 4, supplierId: 404, supplier: "邵武市方成矿业有限公司",
    filename: "", type: "营业执照", name: "营业执照",
    certNo: "350700000000001", issuedDate: "2020-01-01", expiryDate: "",
    daysLeft: null, status: "noExpiry", designated: "",
  },
]

const data: SupplierCertData = {
  rows, total: 4, expired: 1, due: 1, valid: 1, noExpiry: 1, suppliers: 4,
}

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })
}

/** readAsText 会吃掉 UTF-8 BOM，BOM 单独按原始字节验。 */
function readBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  })
}

const tableOf = () => screen.getByRole("table")

beforeEach(() => {
  Object.defineProperty(URL, "createObjectURL", {
    value: vi.fn(() => "blob:mock"),
    configurable: true,
    writable: true,
  })
  Object.defineProperty(URL, "revokeObjectURL", {
    value: vi.fn(),
    configurable: true,
    writable: true,
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("供应商资质管理页", () => {
  it("汇总卡、预警条与表格：过期 / 临期一眼可见", () => {
    render(<SupplierCertView data={data} />)

    expect(screen.getByText("供应商资质证件")).toBeInTheDocument()
    const alert = screen.getByRole("status")
    expect(alert).toHaveTextContent("1 张证件已过期、1 张 30 天内到期")
    expect(alert).toHaveTextContent("湖南建湾铁合金贸易有限责任公司 · ISO9001 · 超期 30 天")
    expect(alert).toHaveTextContent("衡山县湘衡高岭土有限责任公司 · 安全生产许可证 · 剩 20 天")

    const table = tableOf()
    expect(within(table).getByRole("columnheader", { name: "原件" })).toBeInTheDocument()
    expect(within(table).getByText("自贡市银鑫化工有限责任公司")).toBeInTheDocument()
    expect(within(table).getByText("FM 70107")).toBeInTheDocument()
    expect(within(table).getByText("营业执照副本")).toBeInTheDocument()
  })

  it("原件列：有文件给查看 / 下载链接，下载带 attachment 参数；无文件显示「—」", () => {
    render(<SupplierCertView data={data} />)
    const table = tableOf()

    const view = within(table).getByRole("link", { name: "查看 营业执照副本 原件" })
    expect(view).toHaveAttribute("href", "/api/suppliers/101/docs/1/file")
    expect(view).toHaveAttribute("target", "_blank")

    const download = within(table).getByRole("link", { name: "下载 营业执照副本" })
    expect(download).toHaveAttribute(
      "href",
      "/api/suppliers/101/docs/1/file?download=1",
    )

    // 第 3、4 行没有原件文件：不出链接，只在原件列显示「—」
    expect(screen.queryByRole("link", { name: "查看 安全生产许可证 原件" })).toBeNull()
    expect(screen.queryByRole("link", { name: "下载 安全生产许可证" })).toBeNull()
    expect(
      document.querySelectorAll('[title="该证件没有原件文件"]').length,
    ).toBeGreaterThan(0)
  })

  it("搜索：按供应商 / 证号过滤；无结果出空态，点「清除筛选」恢复", async () => {
    const user = userEvent.setup()
    render(<SupplierCertView data={data} />)
    const search = screen.getByRole("searchbox", { name: "搜索供应商、证件名称或证号" })

    await user.type(search, "FM 70107")
    await waitFor(() => {
      expect(within(tableOf()).queryByText("自贡市银鑫化工有限责任公司")).toBeNull()
    })
    expect(within(tableOf()).getByText("湖南建湾铁合金贸易有限责任公司")).toBeInTheDocument()

    await user.clear(search)
    await user.type(search, "不存在的供应商")
    expect(screen.getByText("没有匹配的证件")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "导出" })).toBeDisabled()

    await user.click(screen.getByRole("button", { name: "清除筛选" }))
    await waitFor(() => {
      expect(within(tableOf()).getByText("自贡市银鑫化工有限责任公司")).toBeInTheDocument()
    })
    expect(screen.queryByText("没有匹配的证件")).toBeNull()
  })

  it("状态筛选：预警条「只看已过期」与状态 chip 同源，筛后只剩过期证件", async () => {
    const user = userEvent.setup()
    render(<SupplierCertView data={data} />)

    const statusGroup = screen.getByRole("group", { name: "按状态筛选" })
    expect(
      within(statusGroup).getByRole("button", { name: /已过期/ }),
    ).toHaveTextContent("1")

    await user.click(screen.getByRole("button", { name: /只看已过期/ }))
    await waitFor(() => {
      expect(
        within(statusGroup).getByRole("button", { name: /已过期/ }),
      ).toHaveAttribute("aria-pressed", "true")
    })
    const table = tableOf()
    expect(within(table).getByText("湖南建湾铁合金贸易有限责任公司")).toBeInTheDocument()
    expect(within(table).queryByText("自贡市银鑫化工有限责任公司")).toBeNull()
    expect(within(table).queryByText("衡山县湘衡高岭土有限责任公司")).toBeNull()
  })

  it("分组方式：按供应商 4 组、按类型 3 组，分组时不出表格、切回不分组恢复表格", async () => {
    const user = userEvent.setup()
    render(<SupplierCertView data={data} />)

    const groupSelect = screen.getByRole("combobox", { name: "分组方式" })
    expect(groupSelect).toHaveTextContent("不分组")

    await user.click(groupSelect)
    await user.click(await screen.findByRole("option", { name: "按供应商" }))
    await waitFor(() => {
      expect(document.querySelectorAll("section")).toHaveLength(4)
    })
    expect(screen.queryByRole("table")).toBeNull()
    const supplierSections = [...document.querySelectorAll("section")]
    expect(supplierSections.some((s) => s.textContent?.includes("自贡市银鑫化工有限责任公司"))).toBe(true)
    expect(supplierSections.every((s) => s.textContent?.includes("1 张"))).toBe(true)

    await user.click(screen.getByRole("combobox", { name: "分组方式" }))
    await user.click(await screen.findByRole("option", { name: "按类型" }))
    await waitFor(() => {
      expect(document.querySelectorAll("section")).toHaveLength(3)
    })
    const typeSections = [...document.querySelectorAll("section")]
    const license = typeSections.find((s) => s.textContent?.includes("营业执照"))
    expect(license?.textContent).toContain("2 张")
    expect(license?.textContent).toContain("邵武市方成矿业有限公司")

    await user.click(screen.getByRole("combobox", { name: "分组方式" }))
    await user.click(await screen.findByRole("option", { name: "不分组" }))
    await waitFor(() => {
      expect(screen.getByRole("table")).toBeInTheDocument()
    })
    expect(document.querySelectorAll("section")).toHaveLength(0)
  })

  it("导出 CSV：BOM + 表头，只导当前筛选结果", async () => {
    const user = userEvent.setup()
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {})
    render(<SupplierCertView data={data} />)

    await user.click(screen.getByRole("button", { name: "导出" }))
    const createObjectURL = URL.createObjectURL as unknown as ReturnType<typeof vi.fn>
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    const blob = createObjectURL.mock.calls[0][0] as Blob
    expect(blob.type).toBe("text/csv;charset=utf-8")
    const all = await readBlob(blob)
    expect([...(await readBytes(blob)).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    expect(all.startsWith("供应商,定点状态,证件类型,证件名称,证号,发证日期,到期日,剩余天数,状态\r\n")).toBe(true)
    expect(all.split("\r\n")).toHaveLength(5)
    expect(all).toContain("湖南建湾铁合金贸易有限责任公司,非定点,ISO9001,质量管理体系认证,FM 70107,2023-01-01,2026-01-01,-30,已过期")
    expect(anchorClick).toHaveBeenCalledTimes(1)
    expect(anchorClick.mock.instances[0]).toBeInstanceOf(HTMLAnchorElement)
    expect((anchorClick.mock.instances[0] as HTMLAnchorElement).download).toMatch(/^供应商资质-\d{4}-\d{2}-\d{2}\.csv$/)

    // 筛到已过期后再导出：只剩 1 条数据行
    await user.click(screen.getByRole("button", { name: /只看已过期/ }))
    await user.click(screen.getByRole("button", { name: "导出" }))
    expect(createObjectURL).toHaveBeenCalledTimes(2)
    const filtered = await readBlob(createObjectURL.mock.calls[1][0] as Blob)
    expect(filtered.split("\r\n")).toHaveLength(2)
    expect(filtered).toContain("湖南建湾铁合金贸易有限责任公司")
    expect(filtered).not.toContain("自贡市银鑫化工有限责任公司")
  })

  it("非管理员不显示上传入口；管理员点击后复用上传弹窗并默认带入筛选出的唯一供应商", async () => {
    const user = userEvent.setup();
    const options = [
      { id: "101", name: "自贡市银鑫化工有限责任公司" },
      { id: "202", name: "湖南建湾铁合金贸易有限责任公司" },
      { id: "303", name: "衡山县湘衡高岭土有限责任公司" },
      { id: "404", name: "邵武市方成矿业有限公司" },
    ];

    const { unmount } = render(<SupplierCertView data={data} />);
    expect(screen.queryByRole("button", { name: "上传证件" })).toBeNull();
    unmount();

    render(<SupplierCertView data={data} canUpload supplierOptions={options} />);
    await user.click(screen.getByRole("button", { name: /只看已过期/ }));
    await user.click(screen.getByRole("button", { name: "上传证件" }));

    expect(screen.getByText("上传资质证件")).toBeInTheDocument();
    expect(screen.getByLabelText("供应商")).toBeInTheDocument();
    expect(screen.getByText(/归到「湖南建湾铁合金贸易有限责任公司」/)).toBeInTheDocument();
  })
})
