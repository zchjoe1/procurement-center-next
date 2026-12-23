/**
 * 服务端启动钩子。调度器挂在这里，跟着 Next 进程走 —— 新项目是单容器
 * standalone 部署（docker-compose.yml），进程只有一个，不需要独立 sidecar。
 *
 * ⛔ 只跑 Node runtime：Edge runtime 里没有 Prisma/SQLite，import 会直接炸。
 * ⛔ 不写死任务：具体任务在 lib/scheduler.ts 里注册，这个文件只负责调一次。
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return

  const { ensureSqlitePragmas } = await import("./lib/db")
  await ensureSqlitePragmas()

  const { startScheduler } = await import("./lib/scheduler")
  startScheduler()
}
