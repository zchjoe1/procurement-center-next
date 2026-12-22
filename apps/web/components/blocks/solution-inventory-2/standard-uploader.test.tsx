import { createRef } from "react"

import { fireEvent, render, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  extractStandard: vi.fn(),
  refresh: vi.fn(),
  toastLoading: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}))

vi.mock("./std-extract-client", () => ({ extractStandard: mocks.extractStandard }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }))
vi.mock("sonner", () => ({
  toast: {
    loading: mocks.toastLoading,
    success: mocks.toastSuccess,
    error: mocks.toastError,
  },
}))

import { StandardUploader, type StandardUploaderHandle } from "./standard-uploader"

const uploadResponse = (body: unknown, ok = true) => ({
  ok,
  json: async () => body,
})

let fetchMock: ReturnType<typeof vi.fn>

function setup() {
  const ref = createRef<StandardUploaderHandle>()
  const { container } = render(<StandardUploader ref={ref} />)
  const input = container.querySelector('input[type="file"]') as HTMLInputElement
  const file = new File(["pdf-bytes"], "铝矾土标准.pdf", { type: "application/pdf" })
  return { ref, input, file }
}

const pick = (input: HTMLInputElement, file: File) =>
  fireEvent.change(input, { target: { files: [file] } })

const formOfCall = (index: number): FormData =>
  fetchMock.mock.calls[index][1].body as FormData

beforeEach(() => {
  vi.clearAllMocks()
  fetchMock = vi.fn()
  vi.stubGlobal("fetch", fetchMock)
})

describe("标准上传（全自动识别 → 直接入库）", () => {
  it("识别成功：按识别字段带原件 POST，成功 toast 并刷新页面", async () => {
    mocks.extractStandard.mockResolvedValue({
      fields: { material_name: "铝矾土", standard_no: "Q/DGS B 208-2026" },
      raw: "RAW-VISION",
      method: "text",
    })
    fetchMock.mockResolvedValue(uploadResponse({ ok: true }))
    const { input, file } = setup()

    pick(input, file)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    expect(mocks.extractStandard).toHaveBeenCalledWith(file)
    expect(fetchMock.mock.calls[0][0]).toBe("/api/standards/upload")
    expect(fetchMock.mock.calls[0][1].method).toBe("POST")
    const form = formOfCall(0)
    expect(form.get("file")).toBe(file)
    expect(form.get("material_name")).toBe("铝矾土")
    expect(form.get("standard_no")).toBe("Q/DGS B 208-2026")
    expect(form.get("raw_vision_output")).toBe("RAW-VISION")

    expect(
      mocks.toastLoading.mock.calls.some(([message]) =>
        String(message).includes("正在识别 铝矾土标准.pdf"),
      ),
    ).toBe(true)
    expect(
      mocks.toastLoading.mock.calls.some(([message]) => message === "识别完成，正在保存…"),
    ).toBe(true)
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        "标准已上传",
        expect.objectContaining({ duration: 4000 }),
      ),
    )
    expect(mocks.refresh).toHaveBeenCalledTimes(1)
  })

  it("ref.open() 触发隐藏文件选择框", () => {
    const { ref, input } = setup()
    const click = vi.spyOn(input, "click").mockImplementation(() => {})
    ref.current?.open()
    expect(click).toHaveBeenCalledTimes(1)
  })

  it("文件超过 20 MB：本地拦截，不识别也不上传", () => {
    const { input, file } = setup()
    Object.defineProperty(file, "size", { value: 21 * 1024 * 1024 })
    pick(input, file)

    expect(mocks.toastError).toHaveBeenCalledWith("文件超过 20 MB 上限（铝矾土标准.pdf）")
    expect(mocks.extractStandard).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("识别不出物料名：直接报错，不提交上传", async () => {
    mocks.extractStandard.mockResolvedValue({
      fields: { material_name: "" },
      raw: "",
      method: "",
    })
    const { input, file } = setup()

    pick(input, file)
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        expect.stringContaining("自动识别没能取出物料名称"),
        expect.objectContaining({ duration: 6000 }),
      ),
    )
    expect(fetchMock).not.toHaveBeenCalled()
    expect(mocks.refresh).not.toHaveBeenCalled()
  })

  it("识别过程抛错：toast 显示错误原因，不提交上传", async () => {
    mocks.extractStandard.mockRejectedValue(new Error("视觉模型不可用"))
    const { input, file } = setup()

    pick(input, file)
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        "视觉模型不可用",
        expect.objectContaining({ duration: 6000 }),
      ),
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("标准号冲突：toast 内「确认覆盖」二次提交带 force=1", async () => {
    mocks.extractStandard.mockResolvedValue({
      fields: { material_name: "铝矾土", standard_no: "Q/DGS B 208-2026" },
      raw: "",
      method: "text",
    })
    fetchMock
      .mockResolvedValueOnce(
        uploadResponse({
          conflict: true,
          level: "newer",
          existing: {
            id: 7,
            standard_no: "Q/DGS B 208-2026",
            material_name: "铝矾土",
            effective_date: "2025-01-01",
          },
          new_effective_date: "2027-01-01",
        }),
      )
      .mockResolvedValueOnce(uploadResponse({ ok: true, updated: true }))
    const { input, file } = setup()

    pick(input, file)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    const conflictCall = mocks.toastLoading.mock.calls.find(
      ([, options]) => options?.action,
    )
    expect(conflictCall).toBeTruthy()
    expect(conflictCall![0]).toContain("标准号重复：Q/DGS B 208-2026")
    expect(conflictCall![0]).toContain("库里已有同号标准，本次执行日期更新")
    expect(conflictCall![1].action.label).toBe("确认覆盖")

    conflictCall![1].action.onClick()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(formOfCall(1).get("force")).toBe("1")
    expect(formOfCall(1).get("material_name")).toBe("铝矾土")
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        "已覆盖同号标准",
        expect.objectContaining({ duration: 4000 }),
      ),
    )
    expect(mocks.refresh).toHaveBeenCalledTimes(1)
  })

  it("版本替换候选：确认后按 force_replace 提交旧标准 id", async () => {
    mocks.extractStandard.mockResolvedValue({
      fields: { material_name: "铝矾土", standard_no: "Q/DGS B 208-2027" },
      raw: "",
      method: "text",
    })
    fetchMock
      .mockResolvedValueOnce(
        uploadResponse({
          replaceCandidate: { oldId: 12, oldNo: "Q/DGS B 208-2026", oldName: "铝矾土" },
        }),
      )
      .mockResolvedValueOnce(uploadResponse({ ok: true }))
    const { input, file } = setup()

    pick(input, file)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    const replaceCall = mocks.toastLoading.mock.calls.find(
      ([, options]) => options?.action,
    )
    expect(replaceCall).toBeTruthy()
    expect(replaceCall![0]).toContain("检测到版本替换：Q/DGS B 208-2026（铝矾土）")
    expect(replaceCall![1].action.label).toBe("确认替换")

    replaceCall![1].action.onClick()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(formOfCall(1).get("force_replace")).toBe("12")
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(1))
  })

  it("上传失败：toast 给出服务端原因，不刷新页面", async () => {
    mocks.extractStandard.mockResolvedValue({
      fields: { material_name: "铝矾土" },
      raw: "",
      method: "",
    })
    fetchMock.mockResolvedValue(uploadResponse({ ok: false, error: "标准号格式不正确" }))
    const { input, file } = setup()

    pick(input, file)
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        "标准号格式不正确",
        expect.objectContaining({ id: expect.anything() }),
      ),
    )
    expect(mocks.refresh).not.toHaveBeenCalled()
  })

  it("needReview：成功 toast 提示人工复核", async () => {
    mocks.extractStandard.mockResolvedValue({
      fields: { material_name: "铝矾土" },
      raw: "",
      method: "",
    })
    fetchMock.mockResolvedValue(uploadResponse({ ok: true, created: true, needReview: true }))
    const { input, file } = setup()
    pick(input, file)
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        expect.stringContaining("请人工复核"),
        expect.objectContaining({ id: expect.anything() }),
      ),
    )
  })

  it("确认弹窗期间禁止再次选文件，避免并发上传", async () => {
    mocks.extractStandard.mockResolvedValue({
      fields: { material_name: "铝矾土", standard_no: "Q/DGS B 208-2026" },
      raw: "",
      method: "",
    })
    fetchMock.mockResolvedValue(
      uploadResponse({
        conflict: true,
        level: "same",
        existing: { id: 7, standard_no: "Q/DGS B 208-2026", material_name: "铝矾土" },
      }),
    )
    const { input, file } = setup()
    pick(input, file)
    await waitFor(() => expect(mocks.toastLoading).toHaveBeenCalledTimes(3))
    const callsBefore = fetchMock.mock.calls.length
    pick(input, new File(["pdf-bytes-2"], "另一份.pdf", { type: "application/pdf" }))
    expect(mocks.toastError).toHaveBeenCalledWith("上一份标准还在处理中，请稍候")
    expect(fetchMock.mock.calls.length).toBe(callsBefore)
  })
})
