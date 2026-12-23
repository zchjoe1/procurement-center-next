import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { LoginForm } from "./login-form"

function renderLogin() {
  return renderToStaticMarkup(
    <LoginForm
      showPassword={false}
      onTogglePassword={() => {}}
      onSubmit={() => {}}
      error=""
      submitting={false}
    />
  )
}

describe("LoginForm", () => {
  it("水合前的服务端 HTML 用 POST 提交且按钮禁用，密码不会拼进 URL", () => {
    const html = renderLogin()
    expect(html).toContain('method="post"')
    expect(html).toMatch(/<button(?=[^>]*type="submit")(?=[^>]*disabled)[^>]*>/)
  })
})
