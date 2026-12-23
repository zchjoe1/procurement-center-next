import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { HOME_PATH } from "../lib/auth-service"
import { SignInCard } from "./sign-in-card"

const push = vi.fn()
const refresh = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}))

type LoginBody = { username: string; password: string }

const fetchMock = vi.fn<(input: string, init?: RequestInit) => Response>()

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

function renderCard() {
  const user = userEvent.setup()
  render(<SignInCard />)
  return {
    user,
    username: screen.getByLabelText("账号"),
    password: screen.getByLabelText("密码"),
    submit: screen.getByRole("button", { name: /^登录/ }),
  }
}

/** Fill both fields the way a signed-in visitor would. */
async function fillValid(
  user: ReturnType<typeof userEvent.setup>,
  fields: { username: HTMLElement; password: HTMLElement }
) {
  await user.type(fields.username, "admin")
  await user.type(fields.password, "test-pass-123")
}

function postedBody(): LoginBody {
  const [, init] = fetchMock.mock.calls[0] as [
    string,
    { body: string },
  ]
  return JSON.parse(init.body) as LoginBody
}

describe("SignInCard", () => {
  beforeEach(() => {
    push.mockClear()
    refresh.mockClear()
    fetchMock.mockReset()
    vi.stubGlobal("fetch", fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("starts empty, with no error showing", () => {
    const { username, password } = renderCard()

    expect(username).toHaveValue("")
    expect(password).toHaveValue("")
    expect(username).not.toHaveAttribute("aria-invalid")
    expect(password).not.toHaveAttribute("aria-invalid")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("keeps both providers from the block", () => {
    renderCard()

    expect(
      screen.getByRole("button", { name: "使用 Google 登录" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "使用 GitHub 登录" })
    ).toBeInTheDocument()
  })

  it("draws every button at the default size", () => {
    const { submit } = renderCard()

    // `size="default"` is the button's h-7, 28px in Mira.
    for (const button of [
      screen.getByRole("button", { name: "使用 Google 登录" }),
      screen.getByRole("button", { name: "使用 GitHub 登录" }),
      submit,
    ]) {
      expect(button).toHaveClass("h-7")
    }
  })

  it("lands a signed-in visitor on the Dashboard", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }))
    const { user, submit } = renderCard()
    await fillValid(user, { username: screen.getByLabelText("账号"), password: screen.getByLabelText("密码") })

    await user.click(submit)

    await waitFor(() => expect(push).toHaveBeenCalledWith(HOME_PATH))
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/login", expect.anything())
  })

  it("shows a refused password under the field, and clears it on edit", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ ok: false, error: "账号或密码错误" }, 200)
    )
    const { user, submit, password, username } = renderCard()
    await user.type(username, "admin")
    await user.type(password, "test-pass-123")
    await user.click(submit)

    const error = await screen.findByRole("alert")
    expect(error).toHaveTextContent("账号或密码错误")
    expect(password).toHaveAttribute("aria-invalid", "true")
    expect(password).toHaveAttribute("aria-describedby", error.id)
    expect(submit).toBeEnabled()
    expect(push).not.toHaveBeenCalled()

    await user.type(password, "1")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(password).not.toHaveAttribute("aria-invalid")
  })

  it("leaves the checks to the form, not the browser", () => {
    const { username, password } = renderCard()

    expect(username.closest("form")).toHaveAttribute("novalidate")
    expect(username).not.toBeRequired()
    expect(password).not.toBeRequired()
    // Kept for the keyboard and autofill.
    expect(username).toHaveAttribute("type", "text")
    expect(username).toHaveAttribute("autocomplete", "username")
    expect(password).toHaveAttribute("autocomplete", "current-password")
  })

  it.each([
    ["", "", "请输入账号", "username"],
    ["   ", "", "请输入账号", "username"],
    ["admin", "", "请输入密码", "password"],
  ])(
    "refuses %j/%j with “%s”, focuses the field, and posts nothing",
    async (usernameValue, passwordValue, message, refusedField) => {
      const { user, submit, username, password } = renderCard()

      await user.clear(username)
      if (usernameValue) await user.type(username, usernameValue)
      if (passwordValue) await user.type(password, passwordValue)
      await user.click(submit)

      // Both fields can refuse at once, so the message names the element:
      // the field that was refused shows it, owns focus, and is flagged.
      const error = await screen.findByText(message)
      expect(error).toHaveAttribute("role", "alert")
      const refused = refusedField === "username" ? username : password
      expect(refused).toHaveAttribute("aria-invalid", "true")
      expect(refused).toHaveAttribute("aria-describedby", error.id)
      expect(refused.closest("[data-slot=field]")).toHaveAttribute(
        "data-invalid",
        "true"
      )
      expect(refused).toHaveFocus()
      expect(submit).toBeEnabled()
      expect(fetchMock).not.toHaveBeenCalled()
      expect(push).not.toHaveBeenCalled()
    }
  )

  it("toggles the password's visibility", async () => {
    const { user, password } = renderCard()

    expect(password).toHaveAttribute("type", "password")
    await user.click(screen.getByRole("button", { name: "显示密码" }))
    expect(password).toHaveAttribute("type", "text")
    await user.click(screen.getByRole("button", { name: "隐藏密码" }))
    expect(password).toHaveAttribute("type", "password")
  })

  it("sends the account without the spaces around it", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }))
    const { user, submit, username, password } = renderCard()

    await user.type(username, "  admin  ")
    await user.type(password, "test-pass-123")
    await user.click(submit)

    await waitFor(() => expect(push).toHaveBeenCalledWith(HOME_PATH))
    expect(postedBody()).toEqual({ username: "admin", password: "test-pass-123" })
  })

  it("reports a network failure under the field", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    const { user, submit, password } = renderCard()
    await fillValid(user, { username: screen.getByLabelText("账号"), password })

    await user.click(submit)

    const error = await screen.findByRole("alert")
    expect(error).toHaveTextContent("网络错误，请稍后重试")
    expect(push).not.toHaveBeenCalled()
  })

  it("水合前的服务端 HTML 用 POST 提交且按钮禁用，密码不会拼进 URL", () => {
    const html = renderToStaticMarkup(<SignInCard />)
    expect(html).toContain('method="post"')
    expect(html).toMatch(/<button(?=[^>]*type="submit")(?=[^>]*disabled)[^>]*>/)
  })
})
