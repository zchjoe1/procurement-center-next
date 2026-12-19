import { existsSync } from "node:fs"
import path from "node:path"

import { USER } from "@/components/app-shell/data"

import {
  DEMO_ACCOUNT,
  HOME_PATH,
  sendMagicLink,
  SIGN_IN_PATH,
} from "./auth-service"

// Vitest runs from the repo root.
const APP = path.resolve(process.cwd(), "app")

describe("auth service", () => {
  it("approves the account the shell's menu shows", () => {
    expect(DEMO_ACCOUNT.email).toBe(USER.subtitle)
  })

  it("sends the magic link to the demo account, however it is typed", async () => {
    await expect(sendMagicLink(DEMO_ACCOUNT.email)).resolves.toEqual({
      ok: true,
    })
    await expect(
      sendMagicLink(`  ${DEMO_ACCOUNT.email.toUpperCase()} `)
    ).resolves.toEqual({ ok: true })
  })

  it("refuses any other address", async () => {
    await expect(sendMagicLink("someone@company.com")).resolves.toEqual({
      ok: false,
      error: "This email is not approved for a workspace.",
    })
  })

  it("names routes that exist", () => {
    expect(existsSync(path.join(APP, "(auth)", SIGN_IN_PATH, "page.tsx"))).toBe(
      true
    )
    expect(existsSync(path.join(APP, "(app)", HOME_PATH, "page.tsx"))).toBe(
      true
    )
  })
})
