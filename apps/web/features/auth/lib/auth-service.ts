import { USER } from "@/components/app-shell/data"

// The demo auth service. There is no inbox and no session: the one approved
// address is the account the shell's menu shows, and its magic link lands
// straight on the Dashboard, as the emailed link would. Every call waits as a
// round trip to a server would, so the form and the sign-out dialog show
// their pending state; under test the wait is zero.

/** The sign-in page, `app/(auth)/sign-in/page.tsx`. */
export const SIGN_IN_PATH = "/sign-in"

/** Where a signed-in visitor lands: the Dashboard. */
export const HOME_PATH = "/"

/** The shell's USER in components/app-shell/data.ts. The line under its name
 * in the account menu is its email. */
export const DEMO_ACCOUNT = { email: USER.subtitle } as const

const LATENCY_MS = process.env.NODE_ENV === "test" ? 0 : 600

const delay = () =>
  new Promise<void>((resolve) => setTimeout(resolve, LATENCY_MS))

const sameEmail = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase()

type MagicLinkResult = { ok: true } | { ok: false; error: string }

// BACKEND: POST the address to your magic-link endpoint. It checks the address
// against the workspace's approved list and emails the link; the link's own
// route starts the session and lands on HOME_PATH.
export async function sendMagicLink(email: string): Promise<MagicLinkResult> {
  await delay()
  if (!sameEmail(email, DEMO_ACCOUNT.email)) {
    return { ok: false, error: "This email is not approved for a workspace." }
  }
  return { ok: true }
}

// POST /api/auth/logout：服务端删会话行 + 清 HttpOnly cookie。
// 失败（网络异常等）也立即返回，由调用方继续跳登录页；会话只能靠服务端删。
export async function signOut() {
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
    })
  } catch {
    // 网络异常：仍让调用方跳到登录页，避免卡在弹窗里。
  }
}

/** A full load rather than a client navigation: it drops the router cache,
 * so nothing this account loaded stays in memory. */
export function leaveForSignIn() {
  window.location.replace(SIGN_IN_PATH)
}
