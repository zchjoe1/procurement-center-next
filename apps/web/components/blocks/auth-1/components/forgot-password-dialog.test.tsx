import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { ForgotPasswordDialog } from "./forgot-password-dialog"

describe("ForgotPasswordDialog", () => {
  it("表单用 POST 提交，原生提交时输入不会拼进 URL", () => {
    render(<ForgotPasswordDialog open onOpenChange={() => {}} />)
    const form = screen
      .getByRole("button", { name: "提交申请" })
      .closest("form")
    expect(form).toHaveAttribute("method", "post")
  })
})
