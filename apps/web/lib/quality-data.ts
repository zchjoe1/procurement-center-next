/**
 * 质量分析取数入口（门面）。
 *
 * 实现已按职责拆到 lib/quality/*（2026-12-21，拆前 2063 行单文件）：
 *  - aggregate.ts  纯口径规则与聚合（无 DB）
 *  - snapshot.ts   本地快照读、年度聚合缓存、KPI/趋势/分页列表
 *  - detail.ts     单条委托检测明细
 *  - catalog.ts    参照标准与最近批次
 *  - home.ts       首页「本月亮点」质量摘要
 *
 * 外部（app / features / api / 测试）继续从 "@/lib/quality-data" 取。
 * 2026-11-29 起不再经 HTTP 打 Nest 后端，改为本进程直查 Prisma 的本地快照，
 * 只有明细页「库里没有这条委托」才去问 LIMS 桥。
 * 口径铁律：所有展示/统计读路径都必须带 `staleAt: null` —— 跨委托复制品
 * 与「本轮未回传」的行不参与任何统计。
 */
export * from "./quality/aggregate"
export * from "./quality/snapshot"
export * from "./quality/detail"
export * from "./quality/catalog"
export * from "./quality/home"
