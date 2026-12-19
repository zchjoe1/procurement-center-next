/** 注册表单校验：与 /api/auth/register 同样的口径，多一条确认密码。 */
export function validateSignUp(input: {
  username: string
  name: string
  password: string
  confirmPassword: string
}): { ok: true } | { ok: false; message: string } {
  const username = input.username.trim()
  const name = input.name.trim()

  if (username.length < 3) {
    return { ok: false, message: "用户名至少 3 个字符" }
  }
  if (!name) {
    return { ok: false, message: "请输入姓名" }
  }
  if (input.password.length < 6) {
    return { ok: false, message: "密码至少 6 位" }
  }
  if (input.password !== input.confirmPassword) {
    return { ok: false, message: "两次密码不一致" }
  }
  return { ok: true }
}
