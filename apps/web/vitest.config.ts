import { fileURLToPath } from "node:url"

import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

/**
 * Vitest runs on its own config, not through Next.
 *
 * 按文件扩展名拆分 node / jsdom 两个 project：
 * - `*.test.ts`（纯后端 / 算法 / API 路由单测）跑在轻量 `node` 环境，
 *   不初始化 jsdom 也不加载 testing-library；
 * - `*.test.tsx`（组件 / 页面交互单测）跑在 `jsdom` + `./test/setup.ts`。
 */
const sharedAlias = { "@": fileURLToPath(new URL(".", import.meta.url)) }

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: sharedAlias,
  },
  test: {
    globals: true,
    // 集成用例直接查本地 SQLite；真实部署由 .env* 注入，测试这里显式兜底。
    // DATABASE_URL 的相对路径以 prisma/schema.prisma 所在目录为基准。
    env: {
      QUALITY_API_URL:
        process.env.QUALITY_API_URL ?? "http://127.0.0.1:3100",
      DATABASE_URL: process.env.DATABASE_URL ?? "file:../data/app.db",
    },
    retry: 0,
    testTimeout: 20_000,
    // 这台机器 24 核，默认 fork 上限会开到 23 个 worker，限到 4 防止挤爆内存。
    maxWorkers: 4,
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          include: ["{app,components,features,hooks,lib}/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "jsdom",
          environment: "jsdom",
          setupFiles: ["./test/setup.ts"],
          include: ["{app,components,features,hooks,lib}/**/*.test.tsx"],
        },
      },
    ],
  },
})
