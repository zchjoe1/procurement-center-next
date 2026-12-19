import type { ReactNode } from "react"

import { Apple } from "@/components/ui/svgs/apple"
import { AppleDark } from "@/components/ui/svgs/appleDark"
import { CursorWordmarkDark } from "@/components/ui/svgs/cursorWordmarkDark"
import { CursorWordmarkLight } from "@/components/ui/svgs/cursorWordmarkLight"
import { GithubDark } from "@/components/ui/svgs/githubDark"
import { GithubLight } from "@/components/ui/svgs/githubLight"
import { Google } from "@/components/ui/svgs/google"
import { MintlifyWordmarkDark } from "@/components/ui/svgs/mintlifyWordmarkDark"
import { MintlifyWordmarkLight } from "@/components/ui/svgs/mintlifyWordmarkLight"
import { OpenaiWordmarkDark } from "@/components/ui/svgs/openaiWordmarkDark"
import { OpenaiWordmarkLight } from "@/components/ui/svgs/openaiWordmarkLight"
import { SlackWordmark } from "@/components/ui/svgs/slackWordmark"
import { StripeWordmark } from "@/components/ui/svgs/stripeWordmark"
import { SupabaseWordmarkDark } from "@/components/ui/svgs/supabaseWordmarkDark"
import { SupabaseWordmarkLight } from "@/components/ui/svgs/supabaseWordmarkLight"

export type AuthProvider = {
  id: string
  label: string
  logo: ReactNode
}

export type TrustBrand = {
  id: string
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

export const AUTH6_PROVIDERS: AuthProvider[] = [
  {
    id: "google",
    label: "Google",
    logo: <Google className="size-4 shrink-0" aria-hidden="true" />,
  },
  {
    id: "apple",
    label: "Apple",
    logo: (
      <ThemeLogo
        light={<Apple className="size-4 shrink-0" aria-hidden="true" />}
        dark={<AppleDark className="size-4 shrink-0" aria-hidden="true" />}
      />
    ),
  },
  {
    id: "github",
    label: "GitHub",
    logo: (
      <ThemeLogo
        light={<GithubLight className="size-4 shrink-0" aria-hidden="true" />}
        dark={<GithubDark className="size-4 shrink-0" aria-hidden="true" />}
      />
    ),
  },
]

export const AUTH6_FOUNDERS_STORY = {
  description: (
    <>
      <span className="block sm:whitespace-nowrap">
        物资采购中心把库存、质量与采购数据汇聚一处，
      </span>
      <span className="block">让团队在同一套系统里高效协作。</span>
    </>
  ),
  cta: "了解更多",
}

export const AUTH6_TRUST_BRANDS: TrustBrand[] = [
  {
    id: "openai",
    logo: (
      <ThemeLogo
        light={
          <OpenaiWordmarkLight
            aria-hidden="true"
            className="h-[1.25rem] w-auto"
          />
        }
        dark={
          <OpenaiWordmarkDark
            aria-hidden="true"
            className="h-[1.25rem] w-auto"
          />
        }
      />
    ),
  },
  {
    id: "stripe",
    logo: <StripeWordmark aria-hidden="true" className="h-[1.35rem] w-auto" />,
  },
  {
    id: "supabase",
    logo: (
      <ThemeLogo
        light={
          <SupabaseWordmarkLight
            aria-hidden="true"
            className="h-[1.14rem] w-auto"
          />
        }
        dark={
          <SupabaseWordmarkDark
            aria-hidden="true"
            className="h-[1.14rem] w-auto"
          />
        }
      />
    ),
  },
  {
    id: "slack",
    logo: (
      <SlackWordmark
        aria-hidden="true"
        className="text-foreground h-[1.14rem] w-auto"
      />
    ),
  },
  {
    id: "cursor",
    logo: (
      <ThemeLogo
        light={
          <CursorWordmarkLight aria-hidden="true" className="h-[1rem] w-auto" />
        }
        dark={
          <CursorWordmarkDark aria-hidden="true" className="h-[1rem] w-auto" />
        }
      />
    ),
  },
  {
    id: "mintlify",
    logo: (
      <ThemeLogo
        light={
          <MintlifyWordmarkLight
            aria-hidden="true"
            className="h-[1.12rem] w-auto"
          />
        }
        dark={
          <MintlifyWordmarkDark
            aria-hidden="true"
            className="h-[1.12rem] w-auto"
          />
        }
      />
    ),
  },
]