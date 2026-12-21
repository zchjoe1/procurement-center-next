import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ChannelsFrame } from "./channels-frame"

type ChannelRow = {
  id: string
  name: string
  description: string
  fields: {
    key: string
    label: string
    secret: boolean
    placeholder: string
    source: "db" | "env" | "default"
    value: string
    masked: boolean
  }[]
  configured: boolean
  lastTest: null
}

function rowsForModels(model = "mimo-v2.6-pro"): ChannelRow[] {
  return [
    {
      id: "llm-models",
      name: "识别模型",
      description: "图片与文本共用一个模型，须支持图片输入。",
      fields: [
        {
          key: "llm.visionModel",
          label: "识别模型",
          secret: false,
          placeholder: "mimo-v2.6-pro",
          source: "db",
          value: model,
          masked: false,
        },
      ],
      configured: true,
      lastTest: null,
    },
  ]
}

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

const fetchMock = vi.fn<
  (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
>()
let putBodies: { updates: { key: string; value: string }[] }[] = []

function setupFetch(options: {
  rows?: ChannelRow[]
  models?: { status: number; body: unknown }
} = {}) {
  const rows = options.rows ?? rowsForModels()
  const models = options.models ?? {
    status: 200,
    body: {
      ok: true,
      models: ["mimo-v2.6-pro", "deepseek-v4.1-flash", "gpt-4o"],
    },
  }
  fetchMock.mockImplementation(async (input, init) => {
    const url = String(input)
    const method = init?.method ?? "GET"
    if (url === "/api/settings/channels" && method === "GET") {
      return jsonResponse({ ok: true, rows })
    }
    if (url === "/api/settings/channels/models") {
      return jsonResponse(models.body, models.status)
    }
    if (url === "/api/settings/channels" && method === "PUT") {
      putBodies.push(JSON.parse(String(init?.body ?? "{}")))
      return jsonResponse({ ok: true, saved: [], cleared: [] })
    }
    throw new Error(`unexpected fetch: ${method} ${url}`)
  })
}

async function openModelsDialog(user: ReturnType<typeof userEvent.setup>) {
  render(<ChannelsFrame />)
  await screen.findByText("识别模型")
  await user.click(screen.getByRole("button", { name: "编辑配置" }))
  const dialog = await screen.findByRole("dialog")
  return dialog
}

beforeEach(() => {
  fetchMock.mockReset()
  putBodies = []
  vi.stubGlobal("fetch", fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("ChannelsFrame 识别模型下拉", () => {
  it("打开弹窗加载网关模型列表，用下拉选择并保存所选模型", async () => {
    const user = userEvent.setup()
    setupFetch()
    const dialog = await openModelsDialog(user)

    const vision = await within(dialog).findByRole("combobox", { name: "识别模型" })
    await waitFor(() =>
      expect(within(dialog).queryByText("正在读取网关模型列表…")).not.toBeInTheDocument()
    )
    expect(
      fetchMock.mock.calls.filter(([input]) => String(input) === "/api/settings/channels/models")
    ).toHaveLength(1)
    // 未保存前不发 PUT、不改配置
    expect(putBodies).toHaveLength(0)

    await user.click(vision)
    await user.click(await screen.findByRole("option", { name: "gpt-4o" }))
    expect(vision).toHaveTextContent("gpt-4o")

    expect(putBodies).toHaveLength(0)

    await user.click(within(dialog).getByRole("button", { name: "保存" }))
    await waitFor(() => expect(putBodies).toHaveLength(1))
    expect(putBodies[0]).toEqual({
      updates: [{ key: "llm.visionModel", value: "gpt-4o" }],
    })
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("已保存值不在网关列表中也显示为当前选项，并可选择留空恢复默认", async () => {
    const user = userEvent.setup()
    setupFetch({
      rows: rowsForModels("legacy-model-2026"),
      models: { status: 200, body: { ok: true, models: ["gpt-4o", "deepseek-v4.1-flash"] } },
    })
    const dialog = await openModelsDialog(user)

    const vision = await within(dialog).findByRole("combobox", { name: "识别模型" })
    await waitFor(() =>
      expect(within(dialog).queryByText("正在读取网关模型列表…")).not.toBeInTheDocument()
    )
    expect(vision).toHaveTextContent("legacy-model-2026")

    await user.click(vision)
    expect(
      await screen.findByRole("option", { name: "legacy-model-2026（当前值）" })
    ).toBeInTheDocument()
    await user.click(await screen.findByRole("option", { name: "gpt-4o" }))

    await user.click(within(dialog).getByRole("button", { name: "保存" }))
    await waitFor(() => expect(putBodies).toHaveLength(1))
    expect(putBodies[0]).toEqual({
      updates: [{ key: "llm.visionModel", value: "gpt-4o" }],
    })
  })

  it("模型列表加载失败时回退手动填写并给出错误与重试", async () => {
    const user = userEvent.setup()
    setupFetch({
      models: {
        status: 502,
        body: { ok: false, error: "网关返回 HTTP 401（Key 可能无效或网关不可用）" },
      },
    })
    const dialog = await openModelsDialog(user)

    const alert = await within(dialog).findByRole("alert")
    expect(alert).toHaveTextContent("模型列表加载失败：网关返回 HTTP 401")
    expect(alert).toHaveTextContent("可直接手动填写模型 ID")
    expect(within(dialog).getByRole("button", { name: "重试" })).toBeInTheDocument()
    expect(
      within(dialog).queryByRole("combobox", { name: "识别模型" })
    ).not.toBeInTheDocument()

    const vision = within(dialog).getByRole("textbox", { name: "识别模型" })
    expect(vision).toHaveValue("mimo-v2.6-pro")
    await user.clear(vision)
    await user.type(vision, "manual-vision-1")
    await user.click(within(dialog).getByRole("button", { name: "保存" }))
    await waitFor(() => expect(putBodies).toHaveLength(1))
    expect(putBodies[0]).toEqual({
      updates: [{ key: "llm.visionModel", value: "manual-vision-1" }],
    })
  })

  it("网关返回空列表时提示并回退手动填写", async () => {
    const user = userEvent.setup()
    setupFetch({ models: { status: 200, body: { ok: true, models: [] } } })
    const dialog = await openModelsDialog(user)

    expect(
      await within(dialog).findByText("网关没有返回可用模型，请手动填写模型 ID。")
    ).toBeInTheDocument()
    expect(within(dialog).queryByRole("combobox", { name: "识别模型" })).not.toBeInTheDocument()
    expect(within(dialog).getByRole("textbox", { name: "识别模型" })).toHaveValue(
      "mimo-v2.6-pro"
    )
  })

  it("列表可用时也能切到手动填写并保存自定义模型 id", async () => {
    const user = userEvent.setup()
    setupFetch()
    const dialog = await openModelsDialog(user)

    await within(dialog).findByRole("combobox", { name: "识别模型" })
    await waitFor(() =>
      expect(within(dialog).queryByText("正在读取网关模型列表…")).not.toBeInTheDocument()
    )
    await user.click(
      within(dialog).getAllByRole("button", { name: "手动填写模型 ID" })[0]
    )
    const vision = within(dialog).getByRole("textbox", { name: "识别模型" })
    await user.clear(vision)
    await user.type(vision, "custom-vision-id")
    expect(
      within(dialog).getByRole("button", { name: "从列表选择" })
    ).toBeInTheDocument()

    await user.click(within(dialog).getByRole("button", { name: "保存" }))
    await waitFor(() => expect(putBodies).toHaveLength(1))
    expect(putBodies[0].updates[0]).toEqual({
      key: "llm.visionModel",
      value: "custom-vision-id",
    })
  })
})
