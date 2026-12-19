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

// BACKEND: POST to your sign-out endpoint, which revokes the session and
// clears its cookie.
export async function signOut() {
  await delay()
}

/** A full load rather than a client navigation: it drops the router cache,
 * so nothing this account loaded stays in memory. */
export function leaveForSignIn() {
  window.location.replace(SIGN_IN_PATH)
}
