import { describe, expect, it } from "vitest"

import { validateSignUp } from "./sign-up-validation"

const valid = {
  username: "alice",
  name: "李四",
  password: "123456",
  confirmPassword: "123456",
}

describe("注册表单校验", () => {
  it("合法输入通过", () => {
    expect(validateSignUp(valid)).toEqual({ ok: true })
  })

  it("用户名 trim 后不足 3 字符被拦下", () => {
    expect(validateSignUp({ ...valid, username: "  ab " })).toEqual({
      ok: false,
      message: "用户名至少 3 个字符",
    })
  })

  it("姓名空白被拦下", () => {
    expect(validateSignUp({ ...valid, name: "   " })).toEqual({
      ok: false,
      message: "请输入姓名",
    })
  })

  it("密码不足 6 位被拦下", () => {
    expect(validateSignUp({ ...valid, password: "12345", confirmPassword: "12345" })).toEqual({
      ok: false,
      message: "密码至少 6 位",
    })
  })

  it("两次密码不一致被拦下", () => {
    expect(validateSignUp({ ...valid, confirmPassword: "654321" })).toEqual({
      ok: false,
      message: "两次密码不一致",
    })
  })
})
