# ReUI 动效检查清单

> 来源：ReUI Agent Skill `motion` 专题（skill 版本 `187f67b76d`），原文 `https://mcp.reui.io/skill/reui/rules/motion.md`。
> 权威顺序：已装样式的动效 > 组件 variants/props > 本清单 > 其他设计建议。ReUI 明确反对「随手加 2–3 个动效」这类通用建议。
> 适用范围：`apps/web`。本清单只管动效；配色、单边框、无自制色带见项目既有铁律，改视觉须老板单独同意。

## 一、已装组件：不许重定时

| 部件 | 时长 |
|---|---|
| Overlays | 100ms |
| Tooltip | 150ms（默认） |
| Sheet / sidebar | 200ms |
| Navigation menu | 300ms，退出 150ms |
| rhea control focus | 200ms |

- [ ] 未在 `components/ui`、`components/reui` 上增删 `duration-*`、`ease-*`、`animate-*`、`transition-*`。
- [ ] 未给 Button 加按下动效（它已有 `active:not-aria-[haspopup]:translate-y-px`）。

## 二、自写代码时长表

**统一入口（2026-12-26 建立）**：

| 层 | 位置 | 用途 |
|---|---|---|
| 根部配置 | `app/layout.tsx` `<MotionConfig reducedMotion="user">` | 全站唯一 `motion/react` 配置入口 |
| CSS 令牌 | `app/globals.css` `@theme inline`：`--ease-reui`、`--ease-reui-out` | 业务 className 用 `ease-reui` / `ease-reui-out`，不手写 `cubic-bezier(...)` |
| TS 常量 | `lib/motion.ts`：`EASE_REUI`、`EASE_REUI_CSS`、`EASE_REUI_OUT_CSS`、`DURATION`、`SPRING`、`SPRING_PANEL` | `motion/react` 与内联样式的唯一取值处 |

| 场景 | 写法 |
|---|---|
| Hover / press / 颜色 | `transition-colors`（150ms，不加 duration / ease 类） |
| 展开 / 显现 | `duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]` |
| 大表面上限 | `duration-300` 同曲线 |
| 自建遮罩 | `duration-100` 同曲线 |
| 媒体 hover 缩放 | `duration-500` 同曲线，`scale-105` 封顶 |
| 侧栏联动宽度 | `duration-200 ease-linear` |
| 拖拽 / 重排 / 布局切换 | `const SPRING = { type: "spring", visualDuration: 0.25, bounce: 0 }`（仅在确有拖拽或布局切换时定义） |

- [ ] `motion/react` 用秒：`{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }`；hover `{ duration: 0.15 }`。
- [ ] 自定义表面按下：`transition-transform active:scale-[0.98] motion-reduce:transition-none`。
- [ ] 同一元素 hover 变色 + 按下缩放：`transition-[color,background-color,border-color,scale]`（`transition-colors` 与 `transition-transform` 互斥，后者会被 `scale-*` 覆盖）。

## 三、硬规则

- [ ] 只动 `transform` 和 `opacity`；颜色只给 hover / press。
- [ ] 无 `transition-all`、无裸 `transition`；无 blur / drop-shadow / backdrop-filter / box-shadow / border-radius / background-position / background-size 动画。
- [ ] 宽高、top、left 动画只出现在侧栏行。
- [ ] 无 `animate-bounce`、无 bounce > 0 的 spring；无 `ease-in` / `ease-out` / `ease-in-out`；`ease-linear` 只给进度、spinner、循环、侧栏。
- [ ] 规范曲线只用 `ease-reui` / `EASE_REUI` / `EASE_REUI_CSS`，不在业务组件里另写 `cubic-bezier(...)`。
- [ ] 只使用 `motion/react`；未引入 framer-motion、GSAP、react-spring。
- [ ] 每视图最多 1 个入场动画（stagger 算 1），且每个动画都有 reduced-motion 路径。
- [ ] 动作后或加载后出现的内容（Alert、字段错误、保存提示、Skeleton 被真数据替换）按「显现」处理，不按入场算。
- [ ] 无逐帧 React state（`requestAnimationFrame`、`useAnimationFrame`、`onUpdate`、scroll/pointermove 监听里 setState）；改用 `useMotionValue` / `useTransform` / CSS 变量。
- [ ] 无永久 `will-change`（仅拖拽期间设置，结束即移除）。
- [ ] 加载态用 `Skeleton`（自带 pulse）放在真实布局里；spinner 只放在忙碌按钮内。
- [ ] 无 SMIL（`<animate>` / `<animateMotion>` / `<animateTransform>`）。
- [ ] 焦点环立现：不给焦点环加 `transition-all`、`transition-shadow` 或裸 `transition`。

## 四、Reduced motion（替代，不是关掉）

- [ ] 位移 / 缩放 / 滑动 / 视差 / 自动滚动替换为 ≤150ms 淡入或瞬时变化；保留颜色、透明度、焦点、进度条、loader、Skeleton pulse、chevron、开关滑块。
- [ ] 静止态即终态：内容不停在 `opacity: 0`、不偏移等待一个不会播放的动画；计数直接显示终值。
- [ ] 每条 CSS 动画都有 `motion-reduce:` 路径；app 根部只放一次 `<MotionConfig reducedMotion="user">`（默认配置忽略系统设置，且管不到 CSS）。
- [ ] 入场位移 ≤8px，起点 scale ≥0.95；不移动超过半视口的表面。
- [ ] `useReducedMotion()` 在服务端返回 `null`：只分支 `animate` / `transition` / `while*` / `exit`，绝不用它决定 JSX、className 或 `initial`。
- [ ] 平滑滚动只在 `motion-safe:scroll-smooth` 下启用；装饰性循环加 `motion-reduce:animate-none`，不用内联 `style={{ animation }}`。
- [ ] 自行移动超过 5 秒的内容（自动播放、跑马灯、滚动条）有可见 Pause 按钮、hover/focus 暂停，reduced motion 下不自动播放。

## 五、性能预算

- [ ] 每视图最多 3 个环境循环（CSS `@keyframes` 动 `transform`/`opacity`、周期 ≥2s），跑满 3 个时离屏暂停；静态 blur >12px 每视图最多 1 个。
- [ ] 每视图最多 50 个动效元素（Skeleton、loader、CSS opacity 循环不计）；JS 驱动动画 ≤20 个。
- [ ] `motion/react` 的 `x` / `y` / `scale` / `rotate` / `pathLength` 及 SVG 目标禁止 `repeat: Infinity`（循环改用 CSS `@keyframes`）；SVG 几何只做一次性动画。
- [ ] JS 驱动循环离屏用 `useInView` / IntersectionObserver 暂停；`content-visibility: auto` 不停止脚本；`setInterval` 循环也监听 `visibilitychange`。
- [ ] Stagger ≤50ms/项（`staggerChildren: 0.05`）、仅前 6 项、整体 ≤500ms、仅首次挂载、表格行或 ≥20 项列表禁用；滚动显现用 `whileInView` + `viewport={{ once: true }}`。
- [ ] 高度显现（`grid-template-rows`）仅由点击/按键触发、≤200ms、同时只开 1 个，禁 `initial={{ height: 0 }}`。
- [ ] `layout` 属性同时只给 1 个列表（约 20 个元素），禁用于 data-grid 与虚拟滚动行；拖拽重排走 `@reui/sortable` 或 `@reui/kanban`。
- [ ] `AnimatePresence mode="wait"` 仅配 ≤150ms 退出；首屏已有内容外层加 `initial={false}`。
- [ ] 不把 hero 或最大标题藏在 motion/react `initial={{ opacity: 0 }}` 后。

## 六、本项目落点（实测 2026-12-26）

| 文件 | 现状 | 约束 |
|---|---|---|
| `components/app-shell/app-sidebar.tsx` | 侧栏 `transition-[left/width] duration-200 ease-linear motion-reduce:transition-none`、面板 `transition-opacity duration-200` | 与 ReUI 规则一致；勿改时长 |
| `components/app-shell/mobile-nav.tsx` | `SPRING_PANEL = { type: "spring", stiffness: 420, damping: 40, mass: 0.5 }`，`useReducedMotion()` 分支 `{ duration: 0 }` | 现有代码，勿擅改；新写的布局弹簧按 ReUI `SPRING`（`visualDuration: 0.25, bounce: 0`） |
| `app/(app)/entity/material/[id]/charts.tsx` | 两张 Recharts 图均 `isAnimationActive={false}` | 实体页已上线，保持无入场动画 |
| `features/dashboard/components/kpi/kpi-row.tsx` | `SERIES_MOTION = { animationDuration: 400, animationEasing: "ease-out" }` | 属 Recharts 数据可视化，不按 UI 动效规则重定时 |
| `app/layout.tsx` | `<MotionConfig reducedMotion="user">` 包在 `ThemeProvider` 内，全站唯一 | 根部只放一次；CSS 动画仍需各自 `motion-reduce:` |
| `lib/motion.ts` + `app/globals.css` `@theme inline` | `EASE_REUI*` / `DURATION` / `SPRING` / `SPRING_PANEL`；`ease-reui` / `ease-reui-out` | 业务自写动效与 `motion/react` 的统一取值入口 |
| `components/top-progress-bar.tsx` | `FINISH_EASE`、`FADE_EASE` 取自 `EASE_REUI_CSS` / `EASE_REUI_OUT_CSS` | 曲线值不变，只收口 |
| `components/app-shell/mobile-nav.tsx` | `SPRING_PANEL` 从 `@/lib/motion` 引入 | 数值不变，只收口；reduced 分支保留 |

## 七、提交前 60 秒自检

1. 新动效是否只动了 `transform` / `opacity`？
2. 时长是否命中第二节表，曲线是否来自统一入口（`ease-reui` / `EASE_REUI` / `SPRING`）？
3. 是否给每个 CSS 动画配了 `motion-reduce:`，给 motion/react 配了 reduced 分支？
4. 本视图入场动画是否 ≤1 个？
5. 未碰 `components/ui`、`components/reui` 的动效类？
6. 跑 `pnpm --filter web typecheck` 与 `pnpm lint`（干净 checkout；本地全仓扫到 `.next` 会有假红）。

## 八、ReUI Lint 规则索引

`reui/no-paint-animation` · `reui/no-main-thread-loop` · `reui/no-frame-setstate` · `reui/loop-offscreen` · `reui/will-change` · `reui/stagger-budget` · `reui/no-layout-transition` · `reui/reduced-motion` · `reui/reduced-motion-ssr` · `reui/no-smil` · `reui/pausable-autoplay` · `reui/focus-transition`
