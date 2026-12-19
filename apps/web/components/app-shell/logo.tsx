import { cn } from "cn"

// 物资采购中心的双环 logo，随明暗主题切换：
// 浅色底用蓝色渐变版，深色底用亮色描边版。
// 内联 SVG 而不是 <img>：hydration 后图片自然宽度会归零（品牌位空白），
// 内联不依赖图片加载。两张图渐变 id 必须分开，避免同名引用取到隐藏那张。
export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative flex size-7 shrink-0 items-center justify-center",
        className
      )}
    >
      <svg
        viewBox="0 0 256 256"
        aria-hidden="true"
        className="size-full dark:hidden"
      >
        <defs>
          <linearGradient id="logo-clear-r1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4A7DB5" />
            <stop offset="1" stopColor="#173F77" />
          </linearGradient>
          <linearGradient id="logo-clear-r2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1B58A1" />
            <stop offset="1" stopColor="#0F2440" />
          </linearGradient>
        </defs>
        <circle
          cx="104"
          cy="128"
          r="48"
          fill="none"
          stroke="url(#logo-clear-r1)"
          strokeWidth="17"
        />
        <circle
          cx="152"
          cy="128"
          r="48"
          fill="none"
          stroke="url(#logo-clear-r2)"
          strokeWidth="17"
        />
        <path
          d="M128 80 A48 48 0 0 1 128 176 A48 48 0 0 1 128 80"
          fill="none"
          stroke="#173F77"
          strokeWidth="7"
          strokeLinecap="round"
          strokeOpacity="0.85"
        />
      </svg>
      <svg
        viewBox="0 0 256 256"
        aria-hidden="true"
        className="hidden size-full dark:block"
      >
        <defs>
          <linearGradient id="logo-dark-r1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#6FA8E8" />
            <stop offset="1" stopColor="#1B58A1" />
          </linearGradient>
          <linearGradient id="logo-dark-r2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="1" stopColor="#9FC4EA" />
          </linearGradient>
        </defs>
        <circle
          cx="104"
          cy="128"
          r="48"
          fill="none"
          stroke="url(#logo-dark-r1)"
          strokeWidth="17"
        />
        <circle
          cx="152"
          cy="128"
          r="48"
          fill="none"
          stroke="url(#logo-dark-r2)"
          strokeWidth="17"
        />
        <path
          d="M128 80 A48 48 0 0 1 128 176 A48 48 0 0 1 128 80"
          fill="none"
          stroke="#ffffff"
          strokeWidth="7"
          strokeLinecap="round"
          strokeOpacity="0.85"
        />
      </svg>
    </span>
  )
}
