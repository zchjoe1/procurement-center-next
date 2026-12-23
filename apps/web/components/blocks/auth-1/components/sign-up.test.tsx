import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SignUp } from "./sign-up"

const fetchMock = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>()

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

function renderForm() {
  const user = userEvent.setup()
  render(<SignUp />)
  return {
    user,
    username: screen.getByLabelText("用户名"),
    name: screen.getByLabelText("姓名"),
    password: screen.getByLabelText("密码", { exact: true }),
    confirmPassword: screen.getByLabelText("确认密码"),
    submit: screen.getByRole("button", { name: "提交注册申请" }),
  }
}

async function fillValid(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("用户名"), "alice")
  await user.type(screen.getByLabelText("姓名"), "李四")
  await user.type(screen.getByLabelText("密码", { exact: true }), "secret123")
  await user.type(screen.getByLabelText("确认密码"), "secret123")
}

describe("注册表单", () => {
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal("fetch", fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("先做前端校验，非法输入不发请求", async () => {
    const { user, submit } = renderForm()

    await user.click(submit)

    expect(screen.getByRole("alert")).toHaveTextContent("用户名至少 3 个字符")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("两次密码不一致时不发请求", async () => {
    const { user, submit } = renderForm()
    await fillValid(user)
    await user.clear(screen.getByLabelText("确认密码"))
    await user.type(screen.getByLabelText("确认密码"), "different")

    await user.click(submit)

    expect(screen.getByRole("alert")).toHaveTextContent("两次密码不一致")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("提交中禁用按钮，成功后原地显示待审批提示且不跳转", async () => {
    let resolveFetch: (response: Response) => void = () => {}
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve
        })
    )
    const { user, submit } = renderForm()
    await fillValid(user)

    await user.click(submit)
    await waitFor(() => expect(submit).toBeDisabled())
    expect(submit).toHaveTextContent("提交中…")

    resolveFetch(jsonResponse({ ok: true, message: "注册成功，请等待管理员批准" }))
    expect(await screen.findByRole("status")).toHaveTextContent(
      "注册成功，请等待管理员批准"
    )
    expect(screen.queryByRole("button", { name: "提交注册申请" })).toBeNull()
    const [, init] = fetchMock.mock.calls[0] as [string, { body: string }]
    expect(JSON.parse(init.body)).toEqual({
      username: "alice",
      name: "李四",
      password: "secret123",
    })
  })

  it("后端重名错误显示在表单里", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ ok: false, message: "用户名已存在" }, 409)
    )
    const { user, submit } = renderForm()
    await fillValid(user)

    await user.click(submit)

    expect(await screen.findByRole("alert")).toHaveTextContent("用户名已存在")
    expect(screen.queryByRole("status")).toBeNull()
  })

  it("空库引导模式显示管理员提示，提交成功后提示直接前往登录", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        ok: true,
        bootstrap: true,
        message: "首位管理员账号创建成功，请前往登录",
      })
    )
    const user = userEvent.setup()
    render(<SignUp isBootstrap />)

    expect(screen.getByText(/首个注册账号将自动成为管理员/)).toBeInTheDocument()
    const submit = screen.getByRole("button", { name: "创建首个管理员账号" })

    await fillValid(user)
    await user.click(submit)

    expect(await screen.findByRole("status")).toHaveTextContent(
      "首位管理员账号创建成功，请前往登录"
    )
    expect(screen.getByRole("button", { name: "前往登录" })).toHaveAttribute("href", "/sign-in")
  })

  it("水合前的服务端 HTML 用 POST 提交且按钮禁用，密码不会拼进 URL", () => {
    const html = renderToStaticMarkup(<SignUp />)
    expect(html).toContain('method="post"')
    expect(html).toMatch(/<button(?=[^>]*type="submit")(?=[^>]*disabled)[^>]*>/)
  })
})
