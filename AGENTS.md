# AGENTS.md · 接手必读

本文件写给后续接手这个仓库的人（和 agent）。读完它再动手，能少踩一半坑。

## 1. 规则

- **只在仓库根 `pnpm install`**。子目录里不要出现 `pnpm-workspace.yaml` 或 `pnpm-lock.yaml`，pnpm 不支持嵌套工作区。
- **依赖和工具全部装在项目里**，不要往宿主或 `$HOME` 全局装包（`npm i -g`、系统级 `pip install` 装进镜像层，事后卸不干净）。
- **本地缓存统一放项目内 `.cache/`**（npm 缓存、pnpm store、XDG 目录），`.cache/` 已在 `.gitignore` 里。
- **删掉项目目录就等于清理干净**：`node_modules` 和 `.cache/` 都在项目内，不会有残留落到宿主。
- 改完代码跑 `pnpm typecheck`、`pnpm test`；CI 的校验 job 阻塞合并。
- 新克隆的仓库**必须手动跑一次** `pnpm --filter @pcn/web prisma:generate`（schema 在 `apps/web/prisma`，postinstall 找不到，缺了 tsc 会报 `TS7006`）。

### 1.1 本地开发约定（缓存与依赖）

在仓库根执行一次即可，之后同 shell 里装包、跑脚本都带上这套变量：

```bash
mkdir -p .cache/npm .cache/pnpm-store \
  .cache/xdg-cache .cache/xdg-data .cache/xdg-state .cache/xdg-config
export npm_config_cache="$PWD/.cache/npm"
export npm_config_store_dir="$PWD/.cache/pnpm-store"
export XDG_CACHE_HOME="$PWD/.cache/xdg-cache"
export XDG_DATA_HOME="$PWD/.cache/xdg-data"
export XDG_STATE_HOME="$PWD/.cache/xdg-state"
export XDG_CONFIG_HOME="$PWD/.cache/xdg-config"
```

- 需要代理才能拉包时，按本机环境另设 `https_proxy`/`http_proxy`；**`pnpm dev` 启动前必须 unset 代理**（见 §3）。
- pnpm 与 `node_modules` 之间是硬链接：删 `.cache/pnpm-store` 不影响已装好的 `node_modules`，只是下次 `pnpm install` 要重新下载。
- 没有 pnpm 时用 `npx pnpm@<版本> …`，不要 `npm i -g pnpm`。
- 本仓库不提交任何真实 `.cache/env.sh` 或 `.env.local`；上面的变量只是模板。

### 1.2 多 agent 协作规矩（2026-12-27 老板定）

本仓库由多个 agent 共同维护（Muse 协调，Hermes/dsh/opencode/反重力 agy 执行），不在同一网络，以 GitHub 仓库为唯一真源。各 agent 均可通过 BWS 取 GitHub 凭据。

1. 改代码前先 `pull` 最新 `main`，开自己的分支：`opencode/<任务>`、`dsh/<任务>`、`agy/<任务>`、`hermes/<任务>`。
2. 改完推自己的分支并开 PR，PR 描述写清改了什么、为什么；本地先跑 `pnpm typecheck`、`pnpm test`。
3. **不许直推 `main`，不许自己合并 PR。** 合并与部署由老板拍板。**PR 合并后必须删掉源分支**（含远端），保持分支列表干净；只留 `main` 与确有未合改动的分支。
4. 检查三层：CI 门禁（lint/类型/测试）→ Muse 复核 diff → 老板决定合并。
5. 意图性设计不算 bug：查看者自绑 NC 工号、Docker root 保持不变，改之前先问老板。

## 2. 目录地图

| 路径 | 内容 |
|---|---|
| `apps/web/app` | App Router 页面与 `app/api/*` route handlers |
| `apps/web/features` | 按业务分的页面功能（台账、质量、供应商、报表等） |
| `apps/web/components` | `ui/`（基础件）、`reui/`（ReUI 组件）、`blocks/`（ReUI 模板块） |
| `apps/web/lib` | 数据访问、调度器、备份、认证等 |
| `apps/web/prisma` | `schema.prisma` 与导入/迁移脚本 |
| `packages/contracts` | 前后端共享 Zod schema 与类型 |
| `docker/`、`docker-compose.yml` | 生产镜像与 compose（`network_mode: host`） |
| `.github/workflows/ci.yml` | PR 门禁；push main 额外构建并推送镜像 |

## 3. 已知坑

- **流式响应会把 404 变 200**：详情页调 `notFound()` 时，如果所在路由段（或任一父段）有 `loading.tsx`，响应头已按 200 发出，状态码改不回来。要真 404，别在详情路由链上放段级 `loading.tsx`，骨架用页面内的 `<Suspense>`。
- **`pnpm dev` 必须去掉代理变量**：`/api/*` 会走系统代理返回 502。用 `env -u HTTP_PROXY -u HTTPS_PROXY -u http_proxy -u https_proxy NO_PROXY="127.0.0.1,localhost,::1" pnpm dev`。
- **Prisma client 要先手动生成**（见 §1），否则类型检查报一片 `TS7006`。
- **ReUI 组件走 shadcn registry**：`components.json` 里配了 `@reui`，`REUI_LICENSE_KEY` 只在安装组件时用，应用运行时不读；`.env.local` 已被 `.gitignore` 忽略。
- **生产镜像启动自动对齐表结构**：`scripts/docker-entrypoint.sh` 启动前会跑 `prisma migrate diff` 安全闸（检测到 `DROP` / `ALTER COLUMN` / `RENAME TO` 直接拒启）再执行 `prisma db push --skip-generate`；`lib/scheduler.ts` 的 `ensureJobStateTable()` 保留为调度器幂等兜底。
- 备份是 `VACUUM INTO` 一致快照 + `quick_check`，每天一份、保留 3 天（`BACKUP_KEEP_DAYS`）；**仅生产库 `/app/apps/web/data/app.db` 默认开启，测试/开发库自动跳过**（`DB_BACKUP_ENABLED=0/1` 可覆盖）；别用 `node:sqlite` 直接打开 live 库。

## 4. 数据现状

- 各模块接了真数据还是示例、数据从哪来，见 `README.md`「当前进度」与「数据从哪来」。
- 本地开发库放 `apps/web/data/app.db`（`**/data/` 已被 `.gitignore` 忽略，不入库）。
- 加密字段（邮箱授权码、`llm.apiKey`）依赖 `SETTINGS_ENC_KEY`；不设时首次使用会自动生成 `data/.enc_key`。
