import type { ReactNode } from "react"

import { GithubDark } from "@/components/ui/svgs/githubDark"
import { GithubLight } from "@/components/ui/svgs/githubLight"
import { Google } from "@/components/ui/svgs/google"

type AuthProvider = {
  id: string
  label: string
  logo: ReactNode
}

function ThemeLogo({ light, dark }: { light: ReactNode; dark: ReactNode }) {
  return (
    <>
      <span aria-hidden="true" className="dark:hidden">
        {light}
      </span>
      <span aria-hidden="true" className="hidden dark:block">
        {dark}
      </span>
    </>
  )
}

const providerLogoClassName = "size-4 shrink-0"

export const AUTH19_PROVIDERS: AuthProvider[] = [
  {
    id: "google",
    label: "使用 Google 登录",
    logo: <Google className={providerLogoClassName} aria-hidden="true" />,
  },
  {
    id: "github",
    label: "使用 GitHub 登录",
    logo: (
      <ThemeLogo
        light={
          <GithubLight className={providerLogoClassName} aria-hidden="true" />
        }
        dark={
          <GithubDark className={providerLogoClassName} aria-hidden="true" />
        }
      />
    ),
  },
]
