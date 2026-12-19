"use client"

import { type ReactNode } from "react"

import { ChartConfig } from "@/components/ui/chart"

// ─────────────────────────────────────────────────────────────────────────
// Top stats tiles
// ─────────────────────────────────────────────────────────────────────────

export interface StatItem {
  title: string
  value: number
  delta: number
  lastMonth: number
  positive: boolean
  prefix: string
  suffix: string
  format?: (v: number) => string
  lastFormat?: (v: number) => string
}

export function formatNumber(n: number) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M"
  if (n >= 1_000) return n.toLocaleString()
  return n.toString()
}

function formatCurrency(v: number) {
  if (v >= 10_000) return `¥${(v / 10_000).toFixed(1)}万`
  return `¥${v.toLocaleString()}`
}

export const stats: StatItem[] = [
  {
    title: "采购总额",
    value: 1248,
    delta: 4.2,
    lastMonth: 1198,
    positive: true,
    prefix: "",
    suffix: "",
  },
  {
    title: "入库金额",
    value: 482350,
    delta: 6.8,
    lastMonth: 451680,
    positive: true,
    prefix: "$",
    suffix: "",
    format: formatCurrency,
    lastFormat: formatCurrency,
  },
  {
    title: "待补货",
    value: 38,
    delta: 12.5,
    lastMonth: 34,
    positive: false,
    prefix: "",
    suffix: "",
  },
  {
    title: "已缺货",
    value: 9,
    delta: -10.0,
    lastMonth: 10,
    positive: true,
    prefix: "",
    suffix: "",
  },
]

// ─────────────────────────────────────────────────────────────────────────
// Velocity chart (inventory turnover by category)
// ─────────────────────────────────────────────────────────────────────────

export const velocityConfig = {
  velocity: {
    label: "采购额",
    color: "var(--color-purple-500)",
  },
} satisfies ChartConfig

export const velocityData = [
  { category: "钢材", velocity: 876 },
  { category: "有色", velocity: 643 },
  { category: "炉料", velocity: 512 },
  { category: "焊材", velocity: 429 },
  { category: "辅料", velocity: 358 },
  { category: "其他", velocity: 281 },
]

// ─────────────────────────────────────────────────────────────────────────
// Top categories list (right-side companion)
// ─────────────────────────────────────────────────────────────────────────

export type CategoryTrendDirection = "up" | "down"

export interface TopCategory {
  label: string
  href: string
  value: string
  trend: string
  trendDirection: CategoryTrendDirection
  thumbnail: string
  unitsSold: number
}

export const topCategories: TopCategory[] = [
  {
    label: "钢材",
    href: "#category-steel",
    value: "¥182.4万",
    trend: "8.2%",
    trendDirection: "up",
    thumbnail:
      "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=120&h=120&q=80",
    unitsSold: 3789,
  },
  {
    label: "有色金属",
    href: "#category-nonferrous",
    value: "¥124.1万",
    trend: "5.6%",
    trendDirection: "up",
    thumbnail:
      "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=120&h=120&q=80",
    unitsSold: 856,
  },
  {
    label: "炉料",
    href: "#category-burden",
    value: "¥98.7万",
    trend: "1.3%",
    trendDirection: "down",
    thumbnail:
      "https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=120&h=120&q=80",
    unitsSold: 412,
  },
  {
    label: "辅料",
    href: "#category-auxiliary",
    value: "¥54.9万",
    trend: "2.1%",
    trendDirection: "up",
    thumbnail:
      "https://images.unsplash.com/photo-1547949003-9792a18a2601?auto=format&fit=crop&w=120&h=120&q=80",
    unitsSold: 318,
  },
  {
    label: "焊材",
    href: "#category-welding",
    value: "¥42.3万",
    trend: "0.8%",
    trendDirection: "up",
    thumbnail:
      "https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=120&h=120&q=80",
    unitsSold: 1102,
  },
  {
    label: "化工原料",
    href: "#category-chemical",
    value: "¥38.6万",
    trend: "6.4%",
    trendDirection: "up",
    thumbnail:
      "https://images.unsplash.com/photo-1483721310020-03333e577078?auto=format&fit=crop&w=120&h=120&q=80",
    unitsSold: 742,
  },
  {
    label: "其他",
    href: "#category-other",
    value: "¥31.8万",
    trend: "0.6%",
    trendDirection: "down",
    thumbnail:
      "https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=120&h=120&q=80",
    unitsSold: 489,
  },
]

// ─────────────────────────────────────────────────────────────────────────
// Tabbed table data: Products / Activities / Orders
// ─────────────────────────────────────────────────────────────────────────

export type StockStatus = "in_stock" | "low_stock" | "out_of_stock"

export interface ProductRow {
  sku: string
  name: string
  category: string
  vendor: string
  onHand: number
  reorderPoint: number
  status: StockStatus
  unitPrice: number
  retailPrice: number
  rating: number
  reviewCount: number
  thumbnail: string
  updatedAt: string
}

export const products: ProductRow[] = [
  {
    sku: "AP-1042",
    name: "盘条 H08A",
    category: "钢材",
    vendor: "华北钢铁",
    onHand: 184,
    reorderPoint: 60,
    status: "in_stock",
    unitPrice: 24,
    retailPrice: 48,
    rating: 4.6,
    reviewCount: 312,
    thumbnail:
      "https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?auto=format&fit=crop&w=120&h=120&q=80",
    updatedAt: "2h ago",
  },
  {
    sku: "FT-2081",
    name: "铝矾土",
    category: "炉料",
    vendor: "西部炉料",
    onHand: 22,
    reorderPoint: 40,
    status: "low_stock",
    unitPrice: 72,
    retailPrice: 145,
    rating: 4.4,
    reviewCount: 184,
    thumbnail:
      "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=120&h=120&q=80",
    updatedAt: "12 min ago",
  },
  {
    sku: "OW-3014",
    name: "中碳锰铁",
    category: "合金",
    vendor: "中南合金",
    onHand: 0,
    reorderPoint: 25,
    status: "out_of_stock",
    unitPrice: 132,
    retailPrice: 268,
    rating: 4.8,
    reviewCount: 96,
    thumbnail:
      "https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=120&h=120&q=80",
    updatedAt: "1 hr ago",
  },
  {
    sku: "AP-1156",
    name: "药芯焊丝",
    category: "焊材",
    vendor: "金桥焊材",
    onHand: 96,
    reorderPoint: 35,
    status: "in_stock",
    unitPrice: 98,
    retailPrice: 198,
    rating: 4.7,
    reviewCount: 58,
    thumbnail:
      "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=120&h=120&q=80",
    updatedAt: "3 hr ago",
  },
  {
    sku: "BG-4022",
    name: "萤石",
    category: "辅料",
    vendor: "华北矿业",
    onHand: 14,
    reorderPoint: 20,
    status: "low_stock",
    unitPrice: 92,
    retailPrice: 184,
    rating: 4.5,
    reviewCount: 142,
    thumbnail:
      "https://images.unsplash.com/photo-1547949003-9792a18a2601?auto=format&fit=crop&w=120&h=120&q=80",
    updatedAt: "5 hr ago",
  },
  {
    sku: "AC-5008",
    name: "硅铁",
    category: "合金",
    vendor: "西部炉料",
    onHand: 312,
    reorderPoint: 80,
    status: "in_stock",
    unitPrice: 46,
    retailPrice: 92,
    rating: 4.3,
    reviewCount: 410,
    thumbnail:
      "https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=120&h=120&q=80",
    updatedAt: "8 hr ago",
  },
  {
    sku: "AW-6011",
    name: "焦炭",
    category: "炉料",
    vendor: "中南合金",
    onHand: 18,
    reorderPoint: 35,
    status: "low_stock",
    unitPrice: 38,
    retailPrice: 78,
    rating: 4.5,
    reviewCount: 92,
    thumbnail:
      "https://images.unsplash.com/photo-1483721310020-03333e577078?auto=format&fit=crop&w=120&h=120&q=80",
    updatedAt: "30 min ago",
  },
  {
    sku: "DN-7220",
    name: "螺纹钢",
    category: "钢材",
    vendor: "金桥焊材",
    onHand: 142,
    reorderPoint: 50,
    status: "in_stock",
    unitPrice: 64,
    retailPrice: 138,
    rating: 4.6,
    reviewCount: 226,
    thumbnail:
      "https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=120&h=120&q=80",
    updatedAt: "4 hr ago",
  },
  {
    sku: "KN-8133",
    name: "电解镍",
    category: "有色",
    vendor: "华北钢铁",
    onHand: 0,
    reorderPoint: 30,
    status: "out_of_stock",
    unitPrice: 84,
    retailPrice: 168,
    rating: 4.7,
    reviewCount: 71,
    thumbnail:
      "https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=120&h=120&q=80",
    updatedAt: "6 hr ago",
  },
  {
    sku: "JW-9044",
    name: "铬铁",
    category: "合金",
    vendor: "西部炉料",
    onHand: 9,
    reorderPoint: 25,
    status: "low_stock",
    unitPrice: 28,
    retailPrice: 64,
    rating: 4.4,
    reviewCount: 138,
    thumbnail:
      "https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&w=120&h=120&q=80",
    updatedAt: "9 hr ago",
  },
]

export type ActivityKind =
  | "received"
  | "sold"
  | "adjusted"
  | "transferred"
  | "returned"

export interface ActivityRow {
  id: string
  kind: ActivityKind
  product: string
  sku: string
  delta: number
  source: string
  actor: string
  time: string
}

export const activities: ActivityRow[] = [
  {
    id: "ev-1029",
    kind: "received",
    product: "盘条 H08A",
    sku: "AP-1042",
    delta: 60,
    source: "采购单 #4218 · 华北钢铁",
    actor: "采购部",
    time: "12 min ago",
  },
  {
    id: "ev-1028",
    kind: "sold",
    product: "药芯焊丝",
    sku: "AP-1156",
    delta: -3,
    source: "领用单 #11409",
    actor: "生产车间",
    time: "28 min ago",
  },
  {
    id: "ev-1027",
    kind: "adjusted",
    product: "中碳锰铁",
    sku: "OW-3014",
    delta: -2,
    source: "损耗报废",
    actor: "仓库",
    time: "1 hr ago",
  },
  {
    id: "ev-1026",
    kind: "transferred",
    product: "萤石",
    sku: "BG-4022",
    delta: 8,
    source: "二库 → 生产车间",
    actor: "物流",
    time: "2 hr ago",
  },
  {
    id: "ev-1025",
    kind: "returned",
    product: "硅铁",
    sku: "AC-5008",
    delta: 1,
    source: "领用单 #11392 退库",
    actor: "生产车间",
    time: "3 hr ago",
  },
  {
    id: "ev-1024",
    kind: "received",
    product: "铝矾土",
    sku: "FT-2081",
    delta: 40,
    source: "采购单 #4215 · 西部炉料",
    actor: "采购部",
    time: "5 hr ago",
  },
]

export type OrderStatus = "fulfilled" | "processing" | "backorder" | "cancelled"

export interface OrderRow {
  id: string
  customer: string
  items: number
  total: string
  status: OrderStatus
  placedAt: string
}

export const orders: OrderRow[] = [
  {
    id: "#11409",
    customer: "Avery Chen",
    items: 3,
    total: "$594.00",
    status: "processing",
    placedAt: "12 min ago",
  },
  {
    id: "#11408",
    customer: "Noor Khalid",
    items: 2,
    total: "$236.00",
    status: "fulfilled",
    placedAt: "42 min ago",
  },
  {
    id: "#11407",
    customer: "Diego Romero",
    items: 1,
    total: "$268.00",
    status: "backorder",
    placedAt: "1 hr ago",
  },
  {
    id: "#11406",
    customer: "Hana Tanaka",
    items: 5,
    total: "$842.50",
    status: "fulfilled",
    placedAt: "2 hr ago",
  },
  {
    id: "#11405",
    customer: "Sam Whitley",
    items: 2,
    total: "$316.00",
    status: "cancelled",
    placedAt: "3 hr ago",
  },
  {
    id: "#11404",
    customer: "Priya Mehta",
    items: 4,
    total: "$728.00",
    status: "fulfilled",
    placedAt: "4 hr ago",
  },
]

// ─────────────────────────────────────────────────────────────────────────
// Status / kind helpers
// ─────────────────────────────────────────────────────────────────────────

export const STATUS_LABEL: Record<StockStatus, string> = {
  in_stock: "已入库",
  low_stock: "待补货",
  out_of_stock: "已缺货",
}

export const ACTIVITY_LABEL: Record<ActivityKind, string> = {
  received: "已到货",
  sold: "已领用",
  adjusted: "已调整",
  transferred: "已调拨",
  returned: "已退库",
}

export const ORDER_LABEL: Record<OrderStatus, string> = {
  fulfilled: "已完成",
  processing: "处理中",
  backorder: "缺货待补",
  cancelled: "已取消",
}

// Re-exported types
export type { ReactNode }