import type { ReactNode } from "react"

// 日报/周报页签由 AppHeader 注入顶栏正中间（和 Mesh 白板顶部一致），
// 这里只留路由容器，不再在内容区重复渲染。
export default function ScenariosLayout({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-1 flex-col">{children}</div>
}
