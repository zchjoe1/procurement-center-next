/**
 * ReUI 动效规范统一入口，对应 docs/REUI-MOTION.md。
 *
 * - CSS 侧用 `ease-reui` / `ease-reui-out`（app/globals.css @theme inline）。
 * - `motion/react` 与内联样式从本模块取值，不在各处手写曲线或时长。
 * - 根部 `<MotionConfig reducedMotion="user">` 位于 app/layout.tsx。
 */

/** 规范缓动 cubic-bezier(0.22, 1, 0.36, 1)，供 motion/react 使用。 */
export const EASE_REUI = [0.22, 1, 0.36, 1] as const
/** 同曲线 CSS 字符串，供内联样式使用。 */
export const EASE_REUI_CSS = "cubic-bezier(0.22, 1, 0.36, 1)"
/** 进度条淡出用强 ease-out 曲线。 */
export const EASE_REUI_OUT_CSS = "cubic-bezier(0.23, 1, 0.32, 1)"

/** 秒；与 CSS 时长刻度一一对应（150 / 200 / 300 / 100 / 500ms）。 */
export const DURATION = {
  hover: 0.15,
  reveal: 0.2,
  surface: 0.3,
  overlay: 0.1,
  media: 0.5,
} as const

/** 规范弹簧：仅确有拖拽或布局切换时使用。 */
export const SPRING = {
  type: "spring",
  visualDuration: 0.25,
  bounce: 0,
} as const

/** 手机导航抽屉既有弹簧；数值保持原样，只收口到统一入口。 */
export const SPRING_PANEL = {
  type: "spring",
  stiffness: 420,
  damping: 40,
  mass: 0.5,
} as const
