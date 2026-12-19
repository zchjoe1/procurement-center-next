"use client"

import { useEffect, useId, useState, type ComponentProps } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Kbd } from "@/components/ui/kbd"
import {
  SidebarGroup,
  SidebarGroupContent,
} from "@/components/ui/sidebar"
import { SearchIcon } from "lucide-react"
import Link from "next/link"

import { NAV_GROUPS } from "@/components/app-shell/data"

const PAGES = NAV_GROUPS.flatMap((group) =>
  group.items.map((item) => ({
    href: item.href,
    title: item.title,
    group: group.label,
    description: item.description,
  }))
)

export function SearchForm({ ...props }: ComponentProps<"form">) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const searchInputId = useId()

  // 只搜页面（导航配置），不搜业务数据：这里的定位是「快速跳转」。
  const keyword = query.trim().toLowerCase()
  const results = keyword
    ? PAGES.filter(
        (page) =>
          page.title.toLowerCase().includes(keyword) ||
          page.group.toLowerCase().includes(keyword) ||
          page.description.toLowerCase().includes(keyword)
      )
    : []

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        setOpen(true)
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <form {...props}>
      {/* Sidebar */}
      <SidebarGroup className="py-0">
        <SidebarGroupContent className="relative">
          <Button
            id="search"
            type="button"
            variant="outline"
            className="hover:bg-background h-8 w-full justify-start pl-7 font-normal transition-[width] duration-200 ease-linear in-data-[state=collapsed]:w-8! in-data-[state=collapsed]:pl-4! in-data-[state=collapsed]:text-transparent"
            onClick={() => setOpen(true)}
          >
            搜索页面…
          </Button>
          <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 opacity-50 select-none" />
          <Kbd className="absolute top-1/2 right-2 -translate-y-1/2 in-data-[state=collapsed]:hidden">
            ⌘K
          </Kbd>
        </SidebarGroupContent>
      </SidebarGroup>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogHeader className="sr-only">
          <DialogTitle>搜索</DialogTitle>
          <DialogDescription>搜索页面并跳转。</DialogDescription>
        </DialogHeader>
        <DialogContent className="max-w-md px-4 py-2 **:data-[slot=dialog-close]:top-1/2 **:data-[slot=dialog-close]:right-3 **:data-[slot=dialog-close]:-translate-y-1/2 **:data-[slot=dialog-close]:opacity-60">
          <div className="relative flex items-center gap-3">
            <SearchIcon aria-hidden="true" className="pointer-events-none size-4 opacity-60 select-none" />
            <Input
              id={searchInputId}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-10 border-none p-0 shadow-none outline-none focus-visible:ring-0"
              autoFocus
              placeholder="搜索页面，如「质量」「供应商」"
              aria-label="搜索页面"
            />
          </div>

          {keyword ? (
            results.length > 0 ? (
              <ul className="mt-2 max-h-72 overflow-y-auto border-t pt-2">
                {results.map((page) => (
                  <li key={page.href}>
                    <Link
                      href={page.href}
                      onClick={() => {
                        setOpen(false)
                        setQuery("")
                      }}
                      className="hover:bg-accent flex flex-col gap-0.5 rounded-md px-2 py-2"
                    >
                      <span className="text-sm">{page.title}</span>
                      <span className="text-muted-foreground truncate text-xs">
                        {page.group} · {page.description}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground mt-2 border-t pt-3 text-center text-xs">
                没有匹配的页面
              </p>
            )
          ) : null}
        </DialogContent>
      </Dialog>
    </form>
  )
}