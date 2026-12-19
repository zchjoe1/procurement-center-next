import type { Metadata } from "next"

import { Page as Auth1Page } from "@/components/blocks/auth-1/page"

// The signed-out group: no shell. ReUI Auth 1 = 动态网格背景 + 左表单右
// 预览图（2026-11-30 老板终选）。已接真实登录，手机端自动只显表单。
export const metadata: Metadata = {
  title: "登录",
  description: "物资采购中心内部系统登录。",
}

export default function SignInPage() {
  return <Auth1Page />
}
