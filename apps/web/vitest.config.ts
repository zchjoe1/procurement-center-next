import { fileURLToPath } from "node:url"

import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

/**
 * Vitest runs on its own config, not through Next.
 *
 * Next has no test mode, and driving jsdom tests through the framework build
 * would pull in the Tailwind pipeline and the RSC transform for a suite that
 * asserts on structure and behaviour only. jsdom does no layout, so a computed
 * width or a sticky offset is not measurable here; those checks belong in a
 * browser.
 *
 * The `@` alias is repeated rather than read from tsconfig, for the same reason
 * it is stated in tsconfig at all: each tool resolves it itself. It points at
 * the repo root, matching the Next convention `@/* -> ./*` (the Vite bases
 * point theirs at `./src`).
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    globals: true,
    // 集成用例直接查本地 SQLite；真实部署由 .env* 注入，测试这里显式兜底。
    // DATABASE_URL 的相对路径以 prisma/schema.prisma 所在目录为基准。
    env: {
      QUALITY_API_URL:
        process.env.QUALITY_API_URL ?? "http://127.0.0.1:3100",
      DATABASE_URL: process.env.DATABASE_URL ?? "file:../data/app.db",
    },
    setupFiles: ["./test/setup.ts"],
    include: ["{app,components,features,hooks,lib}/**/*.test.{ts,tsx}"],
    // A failing assertion here is a real failure, not a flake. Retrying would
    // only hide an ordering bug until it reappears in CI.
    retry: 0,
    // A page test renders a whole page and drives it through userEvent, a
    // keystroke at a time: 2 to 5 seconds each once forty files run side by
    // side, and past the default 5 on a busy machine. Running out of time is
    // not a failed assertion, so the limit is set where a slow runner still
    // finishes; a test that hangs fails all the same.
    testTimeout: 20_000,
    // 这台机器 24 核，默认 fork 上限会开到 23 个 worker（实测峰值 2193% CPU / 8.0 GB RSS），
    // 和常驻服务抢内存时容易把整机顶爆。限到 4：`vitest run` 的脚本里也显式带了
    // --maxWorkers=4，这里再钉一次，保证 `vitest`（watch）也不会开满。
    maxWorkers: 4,
  },
})
