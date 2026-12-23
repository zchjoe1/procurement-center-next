# 物资采购中心 · 新版

采购中心的重构版。**单应用**：页面、接口、数据库访问都在同一个 Next 进程里。

| 包 | 是什么 |
|---|---|
| `apps/web` | Next.js 16 应用。页面骨架与配色沿用 [Margin](https://margin-finance.reui.io)（ReUI 模板），业务换成采购中心视角；`app/api/*` 是接口层，`lib/db.ts` 直连 Prisma |
| `packages/contracts` | 前后端共享契约：Zod schema、TS 类型、单位换算 |

技术栈：Next.js 16（App Router）· React 19 · TypeScript 6 · Tailwind CSS v4 · ReUI on Base UI · Prisma 6 · SQLite。

> 历史说明：2026-11-29 之前这里是 monorepo 三包（`apps/web` + `apps/api` 的 NestJS 后端 + contracts），部署要两个镜像。现已把后端并入 Next 的 route handlers，只留一个应用、一个容器。

## 快速开始

```bash
pnpm install

cp apps/web/.env.example apps/web/.env.local   # 填 NC_BRIDGE_URL 等本地值

# ⛔ 新克隆的仓库必须先生成 Prisma 客户端，否则 tsc 里 PrismaClient 会退化成
#    any，所有 .map(row => …) 报 TS7006。装依赖时 postinstall 找不到 schema
#   （它在 apps/web/prisma，不在默认位置），这一步 pnpm 不会替你跑。
pnpm --filter @pcn/web prisma:generate

# 数据库：已有库直接放 apps/web/data/app.db；空库先建表
pnpm db:push

# 启动（:3000）
# ⛔ 必须带 env -u，否则 /api/* 会走系统代理返回 502
env -u HTTP_PROXY -u HTTPS_PROXY -u http_proxy -u https_proxy \
  NO_PROXY="127.0.0.1,localhost,::1" pnpm dev
```

打开 http://localhost:3000 ，使用本机数据库里的管理员账号登录（本地初始账号请按你们的部署规范自行创建/重置）。

从手机或别的机器访问前端前，先把你的局域网 IP 加进 `apps/web/next.config.ts` 的 `allowedDevOrigins`，否则页面能开但点不动（React 不 hydrate）。

⛔ 只在**仓库根** `pnpm install`。子目录里不要出现 `pnpm-workspace.yaml` 或 `pnpm-lock.yaml`，pnpm 不支持嵌套工作区。

本地依赖与缓存约定（缓存与 pnpm store 全放项目内 `.cache/`、不往宿主或 `$HOME` 全局装包、删项目目录即全清）见 [`AGENTS.md`](AGENTS.md) §1.1。

## 数据从哪来

- **本库（`apps/web/data/app.db`）**：台账、标准知识库、质量三表、用户与会话。
- **NC 桥**：库存、发票、台账同步直连；首页 KPI、采购趋势、资质预警、标准原件全部读本地表/文件。⛔ 2026-11-30 起不再依赖老采购中心，无 `PROCUREMENT_API_*` 凭据。
- **LIMS 只读桥**：质量明细的实时取数与增量同步走 `NC_BRIDGE_URL`；桥不通时降级到库内快照。

从老库灌数用 `apps/web/prisma/import-*.mjs`（每个脚本都能重跑，内部分段读、先清空再写）。

## 部署（飞牛 NAS）

CI 在 `.github/workflows/ci.yml`：
- **PR**：校验门禁 —— 类型检查 + 构建 + 单测（单测自 2026-12-04 起阻塞合并，无 `continue-on-error`）。
- **push 到 main**：额外构建并推送镜像 `pcn-web`（`latest` + `sha-<commit>`，可精确回滚）。

镜像 job 需要两个仓库设置，缺任一个它会自动跳过（校验 job 照跑）：

| 类型 | 名称 | 值 |
|---|---|---|
| Repository variable | `DOCKERHUB_USER` | Docker Hub 用户名，如 `zchjoe` |
| Repository secret | `DOCKERHUB_TOKEN` | Docker Hub Access Token（Read & Write） |

飞牛上：

```bash
git clone https://github.com/zchjoe1/procurement-center-next.git
cd procurement-center-next
cp .env.deploy.example .env.deploy        # 按需改端口、桥地址
# 拷库前先停掉本机的 dev 服务，否则 WAL 里还有没落盘的事务：
#   -wal / -shm 要和 app.db 一起拷，或者先跑一次 checkpoint 只拷主文件。
mkdir -p data && scp <本机>:/path/apps/web/data/app.db* data/
docker compose --env-file .env.deploy pull      # 没配 DOCKERHUB_* 就跳过这步
docker compose --env-file .env.deploy up -d
```

镜像还没推到 Docker Hub 时，直接在飞牛上构建（慢，但不用等 CI）：

```bash
docker compose --env-file .env.deploy up -d --build
```

| 服务 | 默认宿主端口 | 说明 |
|---|---|---|
| web | 宿主 3000（host 网络） | 老采购中心已停用，新版接管 3000；容器与宿主共用网络栈，`PORT` 由 `.env.deploy` 控制 |

⛔ **必须 host 网络模式**：NC/LIMS 桥只绑宿主回环 `127.0.0.1:18080`；bridge 模式下
`host.docker.internal` 解析到 `172.17.0.1`，实测连接超时，四个同步任务会全部 `fetch failed`。
host 模式下 `ports` / `extra_hosts` 不能配置，容器直接监听 `PUBLISH_WEB_PORT`。

**数据**：SQLite 挂在 `./data`（容器内 `/app/apps/web/data`）。容器**不会**自动改表结构 —— 空库先手工建表，结构变更也手工执行：

```bash
# 镜像名 zchjoe/pcn-web:TAG（TAG 默认 latest，回滚改 sha-<commit>）；prisma 用绝对路径，
# 因为它装在 /app/node_modules 而不是 apps/web 下面。
docker run --rm --env DATABASE_URL="file:/app/apps/web/data/app.db" \
  -v "$PWD/data:/app/apps/web/data" -w /app/apps/web \
  --entrypoint node zchjoe/pcn-web:latest \
  /app/node_modules/prisma/build/index.js db push --skip-generate
```

（230MB 级的库上跑 `db push` 有被杀风险，能不动就别动。）

**桥**：NC/LIMS 只读桥只绑飞牛本机回环，容器走 host 网络模式，直接 `http://127.0.0.1:18080`（与老采购中心同款）。

## 镜像瘦身（待做）

当前镜像用 `next start` 全量运行，约 1.4G —— 由 pnpm 的 node_modules 撑起。压到 400M 的路子是 `output: "standalone"` + `pnpm deploy --prod`，但 pnpm 的软链接与 Prisma 的 `.node` 引擎在 `COPY --from` 下容易断，需要真 Docker 环境验证，别盲改。

## 文档

| 文件 | 内容 |
|---|---|
| [`AGENTS.md`](AGENTS.md) | **接手必读**。规则、目录地图、数据现状、已知坑 |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | 技术决策记录（数据库、认证、ESM、monorepo、后端并入 Next） |
| [`docs/MARGIN-TEMPLATE.md`](docs/MARGIN-TEMPLATE.md) | 模板原版说明（讲的是它自带的财务页面，非本项目的待办） |

## 当前进度

- **合同与发票**：KPI 卡（迷你趋势 + 环比）、月度双柱对比、开票排行、明细表（分页 / 搜索 / 排序 / 期间）
- **标准知识库**：列表（状态页签 + 多字段筛选 + 四卡）、详情
- **质量分析**：年度 KPI、品类分布、检测明细矩阵、单委托明细页
- **工作台 / 采购分析 / 报表**：部分仍走老采购中心或模板示例数据

各模块哪些接了真数据、哪些还是示例，见 `AGENTS.md` §4 —— 那里有完整对照表，别凭界面猜。

## 校验

在仓库根跑：

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```
