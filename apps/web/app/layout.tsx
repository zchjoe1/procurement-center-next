import type { Metadata, Viewport } from "next"
import { Inter } from "next/font/google"
import type { ToasterProps } from "sonner"

import { PwaRegister } from "@/components/pwa-register"
import { ThemeProvider } from "@/components/theme-provider"
import { ZoomLock } from "@/components/zoom-lock"
import { TopProgressBar } from "@/components/top-progress-bar"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"

import "./globals.css"

// Inter, self-hosted by next/font at build time. No runtime request to Google,
// so the app renders identically offline and behind a strict CSP. Exposed as
// --font-inter, which globals.css maps to the Tailwind --font-sans token.
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
})

// The toast classes ReUI's block previews apply (read from
// reui.io/preview/base/dashboard-7). Passing toastOptions replaces the shadcn
// Toaster's own, so its `cn-toast` hook class is kept here.
const TOAST_OPTIONS = {
  classNames: {
    toast: "cn-toast !items-center !gap-2 !px-3 !py-2",
    icon: "!ms-0 !me-0",
    title: "!text-sm !leading-snug !font-medium",
    description: "!text-xs !leading-snug",
  },
} satisfies ToasterProps["toastOptions"]

// Each route sets its own title from its nav item, and the template appends
// the product name to it.
export const metadata: Metadata = {
  title: { default: "采购中心", template: "%s · 采购中心" },
  description: "物资采购、库存、供应商与台账管理。",
  applicationName: "采购中心",
  manifest: "/manifest.webmanifest",
  // 图标与 apple-touch-icon 统一用白底 PNG（与老项目一致：iOS 添加主屏预览用 PNG，
  // 不走深色底 SVG）。深色模式单独给深藏蓝版。
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icon-180.png", sizes: "180x180", type: "image/png" },
      {
        url: "/icon-180-dark.png",
        sizes: "180x180",
        type: "image/png",
        media: "(prefers-color-scheme: dark)",
      },
    ],
  },
  // iOS 全屏 standalone：状态栏不透明；内容顶部安全区由 app-header / 侧栏用 env(safe-area-inset-top) 让开。
  appleWebApp: {
    capable: true,
    title: "采购中心",
    statusBarStyle: "default",
  },
  // Next 16 对 appleWebApp.capable 只输出标准 meta；iOS Safari 仍认 apple- 前缀，显式补上。
  other: {
    "apple-mobile-web-app-capable": "yes",
  },
}

// 手机端固定视口、禁止缩放（与老项目一致）。iOS 会忽略 user-scalable=no，
// 多指手势由 ZoomLock 在客户端拦截。
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  // 浏览器地址栏 / iOS 状态栏取色跟随主题底色（浅色白、深色近黑）。
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0D0F" },
  ],
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    // `suppressHydrationWarning` is required, not cosmetic: next-themes writes
    // the theme class onto <html> from an inline script before React hydrates,
    // so the server markup and the client DOM legitimately disagree here.
    <html lang="zh-CN" className={inter.variable} suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <ZoomLock />
          <PwaRegister />
          {/* The page-load bar, once, above everything the pages render. */}
          <TopProgressBar />
          {/* The sidebar's icon-rail tooltips need one provider above them. */}
          <TooltipProvider>{children}</TooltipProvider>
          {/* One toast region for every page, inside the theme provider so it
              follows the theme. Position and toast classes are the ones ReUI's
              own preview mounts, so the Dashboard's Export toast looks as it
              does there. */}
          <Toaster position="top-center" toastOptions={TOAST_OPTIONS} />
        </ThemeProvider>
      </body>
    </html>
  )
}
