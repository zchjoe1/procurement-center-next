import type { Metadata } from "next"
import { cookies } from "next/headers"

import { getNavItem } from "@/components/app-shell/data"
import { LedgerView } from "@/features/ledger/ledger-view"
import { getSessionUser, SESSION_COOKIE } from "@/lib/auth"
import { getLedgerInitial } from "@/lib/ledger-data"

const PAGE = getNavItem("/ledger/records")

export const metadata: Metadata = {
  title: PAGE.title,
  description: PAGE.description,
}

export default async function RecordsPage({
  searchParams,
}: {
  searchParams?: Promise<{ type?: string; q?: string }>
} = {}) {
  const { type, q } = (await searchParams) ?? {}
  // 台账按工号分权：所有人的可见范围只在本人工号名下（未绑 ⇒ 页面只出绑定引导）。
  const cookieStore = await cookies()
  const user = await getSessionUser(cookieStore.get(SESSION_COOKIE)?.value)
  const initial = await getLedgerInitial(user?.ncPerson ?? "")

  return (
    <>
      <h1 className="sr-only">{PAGE.title}</h1>
      <div className="flex w-full flex-1 flex-col items-start">
        {initial.needBind ? (
          <div className="text-muted-foreground flex min-h-64 w-full flex-col items-center justify-center gap-2 px-4 text-center text-sm">
            <p className="text-foreground text-base font-medium">
              尚未绑定 NC 工号
            </p>
            <p className="max-w-md leading-relaxed">
              绑定本人工号后才能查看自己经手的合同与发票：点击左下角头像 →
              个人资料，填写 NC 工号并保存，然后刷新本页。
            </p>
          </div>
        ) : initial.summary.months.length ? (
          <LedgerView
            key={`${type ?? ""}|${q ?? ""}`}
            initial={initial}
            initialTab={type === "invoice" ? "invoice" : "contract"}
            initialQuery={typeof q === "string" ? q : ""}
          />
        ) : (
          <div className="text-muted-foreground flex min-h-64 w-full items-center justify-center text-sm">
            数据暂不可用（数据源连接失败）。
          </div>
        )}
      </div>
    </>
  )
}
