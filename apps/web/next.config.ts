import type { NextConfig } from "next"

/** Docker build-arg 默认值是 unknown；只有真实提交号才写进服务端构建值。 */
const rawGitSha = process.env.GIT_SHA?.trim()
const buildSha =
  rawGitSha && rawGitSha.toLowerCase() !== "unknown" ? rawGitSha : ""

const nextConfig: NextConfig = {
  // 构建时内联，供 /api/health 读取。dc 更新容器会沿用旧容器的 GIT_SHA，
  // 但 Next 构建产物里已经固化了镜像自己的提交号，运行时 env 无法覆盖它。
  env: {
    PCN_BUILD_SHA: buildSha,
  },
  // 关闭 X-Powered-By: Next.js 响应头，避免对外暴露框架指纹。
  poweredByHeader: false,
  // Prisma 带原生查询引擎（.node 文件），不能进 webpack/turbopack 打包，
  // 必须让它在服务端按 Node 模块原样加载。
  serverExternalPackages: ["@prisma/client"],
  // standalone 的文件追踪只跟着 import 走，看不到 query engine 这种运行时
  // 才 require 的 .node。不显式带上，容器里第一次查库就报
  // "Query engine library for current platform could not be found"。
  outputFileTracingIncludes: {
    "/api/**": ["./node_modules/.prisma/**/*", "./prisma/**/*"],
  },
  // ⛔ 排除运行期数据目录 apps/web/data（含 app.db、.enc_key、db-backups、上传附件等）
  //    以及业务源码/测试文件（防止动态路径构造漏加 turbopackIgnore 时整仓泄进 standalone）。
  outputFileTracingExcludes: {
    "*": [
      "./data/**",
      "./features/**",
      "./components/**",
      "./**/*.test.*",
      "./**/*.spec.*",
    ],
  },
  // 生产镜像用：把 server 运行时依赖抽到 .next/standalone，容器里不用装
  // 整个 node_modules（monorepo 下产出在 apps/web/.next/standalone/apps/web）。
  output: "standalone",
  // Next.js 16.3's `next dev` writes an agent-rules block into AGENTS.md
  // whenever it detects an AI coding agent. It is off here so that file only
  // changes when someone edits it. Remove this line (the default is true) to
  // let Next generate and maintain the block.
  //
  // Since 16.4, `false` also makes every `next dev` delete whatever sits
  // between the `nextjs-agent-rules` BEGIN/END comment markers. The hand-written
  // block at the top of AGENTS.md therefore carries no markers; adding them
  // back gets it deleted on the next dev run.
  agentRules: false,
  // Next.js 16 blocks the dev HMR WebSocket unless the page's Origin host is
  // allowlisted. Browsing the dev server by LAN IP (not localhost) sends that
  // IP as the Origin, so without this the HMR client never connects, React
  // never hydrates, and every button on the page stops responding.
  allowedDevOrigins: ["192.168.1.48", "192.168.1.5"],
  // `next dev` injects a dev-tools badge (the "N" bubble, bottom-left by
  // default) into a <nextjs-portal> on every page. It lands on top of the
  // sidebar's user card and shows up in every review screenshot, which reads
  // as a stray button that belongs to the app. Off. Dev-only either way:
  // `next build` never renders it, so production is unaffected.
  devIndicators: false,
  // 旧链接兜底：5 个财务模板残留路由改成业务语义路径后，旧路径 301 到新路径，
  // 保住收藏夹/外部链接。原「/reports → 报表中心」那条已不需要——/reports 现在
  // 就是报表中心的新路径本身，旧链接直接命中真实页面。
  async redirects() {
    return [
      { source: "/cash/cash-flow", destination: "/inventory/product", statusCode: 301 },
      { source: "/cash/receivables", destination: "/inventory/material", statusCode: 301 },
      { source: "/plan/pnl", destination: "/analysis/procurement", statusCode: 301 },
      { source: "/plan/budgets", destination: "/analysis/quality", statusCode: 301 },
      { source: "/plan/scenarios", destination: "/reports", statusCode: 301 },
      // 分区页旧地址：落到新分区的第一个页面。
      { source: "/cash", destination: "/inventory/product", statusCode: 301 },
      { source: "/plan", destination: "/analysis/procurement", statusCode: 301 },
    ]
  },
  // 三个无副作用的安全响应头。不上 CSP：页面用内联样式与 ReUI 图表，
  // 直接上严格策略会白屏，需单独做策略审计后再加。
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        // SW 脚本必须每次回源校验更新（可缓存会导致新版本迟迟不接管）。
        source: "/service-worker.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, max-age=0, must-revalidate" },
        ],
      },
    ]
  },
}

export default nextConfig
