import { cookies } from "next/headers"
import { redirect } from "next/navigation"

import { getSessionUser, SESSION_COOKIE, type SessionUser } from "@/lib/auth"

/**
 * Server Component 页面/布局级会话校验（不信任可被旁路的 proxy 内部请求头）。
 * 未登录一律跳转 /sign-in。
 */
export async function requireSessionPage(): Promise<SessionUser> {
  const cookieStore = await cookies()
  const user = await getSessionUser(cookieStore.get(SESSION_COOKIE)?.value)
  if (!user) {
    redirect("/sign-in")
  }
  return user
}

/**
 * 管理员专属页面/布局级纵深鉴权：未登录跳 /sign-in，非管理员跳 /?denied=admin。
 */
export async function requireAdminPage(): Promise<SessionUser> {
  const user = await requireSessionPage()
  if (user.role !== "admin") {
    redirect("/?denied=admin")
  }
  return user
}
