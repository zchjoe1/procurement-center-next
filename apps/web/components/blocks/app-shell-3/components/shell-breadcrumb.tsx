"use client"

import { HouseIcon } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"

import { NAV_GROUPS } from "@/components/app-shell/data"

import { BulletSeparator } from "./bullet-separator"

/**
 * 顶栏面包屑：按当前路径在导航配置里反查「分组 › 页面」。
 *
 * ⛔ 不把面包屑写死在这里：导航改一处（`components/app-shell/data.ts`），
 *    侧栏和面包屑同时跟着变，避免两处各维护一份标题。
 */
export function ShellBreadcrumb() {
  const pathname = usePathname()

  const hit = NAV_GROUPS.flatMap((group) =>
    group.items.map((item) => ({ group: group.label, ...item }))
  ).find((item) => item.href === pathname)

  const isHome = pathname === "/"

  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem className="hidden items-center md:flex">
          <BreadcrumbLink
            render={<Link href="/" />}
            className="flex items-center gap-1.5"
          >
            <HouseIcon className="size-4" aria-hidden="true" />
            首页
          </BreadcrumbLink>
        </BreadcrumbItem>
        {isHome ? null : (
          <>
            <BreadcrumbSeparator className="hidden items-center md:flex">
              <BulletSeparator />
            </BreadcrumbSeparator>
            {hit ? (
              <>
                <BreadcrumbItem className="hidden items-center md:flex">
                  <span className="text-muted-foreground">{hit.group}</span>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden items-center md:flex">
                  <BulletSeparator />
                </BreadcrumbSeparator>
                <BreadcrumbItem>
                  <BreadcrumbPage>{hit.title}</BreadcrumbPage>
                </BreadcrumbItem>
              </>
            ) : (
              <BreadcrumbItem>
                <BreadcrumbPage>页面</BreadcrumbPage>
              </BreadcrumbItem>
            )}
          </>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
