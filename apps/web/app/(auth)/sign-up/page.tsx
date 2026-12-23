import type { Metadata } from "next"

import { AuthShell } from "@/components/blocks/auth-1/page"
import { SignUp } from "@/components/blocks/auth-1/components/sign-up"
import { prisma } from "@/lib/db"
import { ensureUserColumns } from "@/lib/user-columns"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "注册",
  description: "申请物资采购中心内部账号，提交后等待管理员批准。",
}

export default async function SignUpPage() {
  let isBootstrap = false
  try {
    await ensureUserColumns()
    isBootstrap = (await prisma.user.count()) === 0
  } catch {
    isBootstrap = false
  }

  return (
    <AuthShell>
      <SignUp isBootstrap={isBootstrap} />
    </AuthShell>
  )
}
