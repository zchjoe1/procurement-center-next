import type { Metadata } from "next"

import { AuthShell } from "@/components/blocks/auth-1/page"
import { SignUp } from "@/components/blocks/auth-1/components/sign-up"

export const metadata: Metadata = {
  title: "注册",
  description: "申请物资采购中心内部账号，提交后等待管理员批准。",
}

export default function SignUpPage() {
  return (
    <AuthShell>
      <SignUp />
    </AuthShell>
  )
}
