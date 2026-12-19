import {
  BookOpen,
  Boxes,
  Building2,
  ChartLine,
  Container,
  FileBarChart,
  FileText,
  FlaskConical,
  LayoutDashboard,
  Settings2,
  Users,
  type LucideIcon,
} from "lucide-react"

// Margin's navigation: the one source for the sidebar, the header breadcrumb,
// and each page's title and description. A new page gets an entry here and a
// route under app/(app)/ at the same href; data.test.ts checks that the two
// agree.

type NavItem = {
  title: string
  href: string
  icon: LucideIcon
  /** One clause on what the page holds; its metadata description. */
  description: string
  /** 仅管理员可见；普通用户的导航与 proxy 双重拦截。 */
  adminOnly?: boolean
}

type NavGroup = {
  label: string
  items: NavItem[]
}

/** The wordmark beside the logo in the sidebar. Page titles name the product
 * in app/layout.tsx. */
export const BRAND = {
  product: "物资采购中心",
} as const

/** The signed-in account in the sidebar footer. The photo is App Shell 17's
 * own, the same one Mesh gives Mira Stone, loaded from Unsplash at runtime;
 * the initials show until it loads, or if it cannot. */
export const USER = {
  name: "Mira Stone",
  subtitle: "mira@reui.io",
  initials: "MS",
  avatar:
    "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=96&h=96&dpr=2&q=80",
} as const

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "工作台",
    items: [
      {
        title: "首页",
        href: "/",
        icon: LayoutDashboard,
        description: "库存与采购的全局概览。",
      },
    ],
  },
  {
    label: "库存",
    items: [
      {
        title: "产品库存",
        href: "/inventory/product",
        icon: Boxes,
        description: "产品库存数量与预警。",
      },
      {
        title: "材料库存",
        href: "/inventory/material",
        icon: Container,
        description: "原材料库存与价格。",
      },
    ],
  },
  {
    label: "分析",
    items: [
      {
        title: "采购分析",
        href: "/analysis/procurement",
        icon: ChartLine,
        description: "采购缺口、成本与趋势分析。",
      },
      {
        title: "质量分析",
        href: "/analysis/quality",
        icon: FlaskConical,
        description: "来料检测与合格率统计。",
      },
      {
        title: "报表中心",
        href: "/reports",
        icon: FileBarChart,
        description: "各类业务报表与导出。",
      },
    ],
  },
  {
    label: "管理",
    items: [
      {
        title: "供应商管理",
        href: "/ledger/suppliers",
        icon: Building2,
        description: "供应商档案、资质与考察报告。",
      },
      {
        title: "台账管理",
        href: "/ledger/records",
        icon: FileText,
        description: "合同与发票两本账，按期间查询与对账。",
      },
      {
        title: "标准知识库",
        href: "/ledger/standards",
        icon: BookOpen,
        description: "物资标准与知识库文档。",
      },
      {
        title: "系统设置",
        href: "/ledger/controls",
        icon: Settings2,
        description: "外部通道、调度任务与系统配置。",
        adminOnly: true,
      },
      {
        title: "用户审批",
        href: "/admin/users",
        icon: Users,
        description: "审批注册申请，批准后方可登录。",
        adminOnly: true,
      },
    ],
  },
]

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items)

/** Whether `href` is the page at `pathname`, or one of its sub-pages. */
export function isActiveHref(pathname: string, href: string) {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}

/** The group and item a path belongs to, for the breadcrumb. */
export function findNavEntry(pathname: string) {
  for (const group of NAV_GROUPS) {
    const item = group.items.find((entry) => isActiveHref(pathname, entry.href))
    if (item) return { group, item }
  }
  return null
}

/** A page's own nav item. Throws on an unknown href, so a typo in a route
 * fails the build instead of rendering a page with no title. */
export function getNavItem(href: string): NavItem {
  const item = NAV_ITEMS.find((entry) => entry.href === href)
  if (!item) throw new Error(`No nav item for "${href}"`)
  return item
}
