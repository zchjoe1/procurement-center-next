/**
 * @pcn/contracts —— 物资采购中心前后端共享契约。
 *
 * 放什么：
 * - 接口的请求 / 响应形状（Zod schema，同时产出 TS 类型）
 * - 跨端一致的枚举与文案常量
 * - 单位换算这类纯函数
 *
 * 不放什么：
 * - 任何 Prisma 模型或数据库字段名。契约描述的是 HTTP 边界，不是表结构；
 *   两者要能各自演进（api 换存储层不该动契约）。
 * - 任何 React / Nest 的依赖。这个包必须能被浏览器、Node、测试三处同时引用。
 *
 * 相对导入必须带 `.js` 后缀：本包按 `nodenext` 编译，api 侧也是
 * `nodenext`，少了后缀在 api 的 tsc 里解析不出来。
 */

export * from "./units.js"
export * from "./inventory/stockout.js"
export * from "./suppliers.js"
