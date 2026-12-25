"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { SearchIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"

export type SearchItem = { id: string; title: string; subtitle: string; href: string }
export type SearchGroup = { key: string; label: string; items: SearchItem[] }

/** 共享检索状态：输入 250ms 防抖、AbortController 取消旧请求、停用即清空。 */
export function useSearchResults(active: boolean) {
  const [query, setQueryState] = useState("")
  const [groups, setGroups] = useState<SearchGroup[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const clear = () => {
    setQueryState("")
    setGroups([])
    setError("")
    setLoading(false)
  }

  const setQuery = (next: string) => {
    setQueryState(next)
    if (!next.trim()) {
      setGroups([])
      setError("")
      setLoading(false)
    } else {
      setError("")
      setLoading(true)
    }
  }

  useEffect(() => {
    if (!active) return
    const keyword = query.trim()
    if (!keyword) return
    let cancelled = false
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(keyword)}`, {
          signal: controller.signal,
          cache: "no-store",
        })
        const payload = (await res.json().catch(() => null)) as
          | { ok?: boolean; groups?: SearchGroup[]; error?: string }
          | null
        if (cancelled) return
        if (!res.ok || !payload?.ok) {
          setGroups([])
          setError(payload?.error || "搜索失败，请稍后重试")
          return
        }
        setGroups(payload.groups ?? [])
        setError("")
      } catch (err) {
        if (cancelled || (err instanceof Error && err.name === "AbortError")) return
        setGroups([])
        setError("网络异常，请稍后重试")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(timer)
      controller.abort()
    }
  }, [active, query])

  return { query, setQuery, groups, loading, error, clear }
}

// 顶栏全局搜索：图标按钮 + Cmd/Ctrl+K 打开。
//
// 2026-12-07 整改：原来是 Dialog + Input 手拼的搜索面板，现改为 shadcn Command
// （cmdk）。全局搜索面板本就是「命令面板」形态，ReUI 的 whenNotToUse 明确指向
// command 而不是 autocomplete；对话框、输入框、键盘导航全部由组件提供。
//
// 2026-12-21 接入真实检索：输入关键词（250ms 防抖）后请求 /api/search，结果按
// 业务域分组（页面 / 供应商 / 库存物料 / 标准 / 合同 / 发票 / 质量 / 考察），
// 点击或回车跳转。服务端已按关键词筛好，cmdk 关闭本地过滤（shouldFilter=false）。
export function SearchMenu({
  variant = "icon",
  onOpen,
}: {
  /** icon：顶栏图标按钮；panel：手机导航面板顶部的整行搜索按钮。 */
  variant?: "icon" | "panel"
  /** 打开搜索面板前的回调（手机端用来先收起导航面板）。 */
  onOpen?: () => void
} = {}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const { query, setQuery: handleQueryChange, groups, loading, error, clear } =
    useSearchResults(open)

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

  // 关闭时清空，避免下次打开还留着上次的关键词与结果。
  const handleOpenChange = (next: boolean) => {
    if (!next) clear()
    setOpen(next)
  }

  // 点搜索：手机端先收起导航面板，再唤起同一个全局搜索面板（⌘K 路径不变）。
  const openSearch = () => {
    onOpen?.()
    setOpen(true)
  }

  const go = (item: SearchItem) => {
    handleOpenChange(false)
    router.push(item.href)
  }

  const keyword = query.trim()
  const hasResults = groups.some((group) => group.items.length > 0)

  return (
    <>
      {variant === "panel" ? (
        <Button
          type="button"
          variant="outline"
          aria-label="打开全局搜索"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={openSearch}
          className="h-11 flex-1 justify-start gap-2 px-3 text-sm font-normal text-muted-foreground"
        >
          <SearchIcon className="size-4" aria-hidden="true" />
          搜索物料、供应商、单据…
        </Button>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="打开全局搜索"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={openSearch}
        >
          <SearchIcon
            className="size-4.5 transition-colors"
            aria-hidden="true"
          />
        </Button>
      )}

      <CommandDialog
        open={open}
        onOpenChange={handleOpenChange}
        title="全局搜索"
        description="搜索全站内容。"
        className="max-w-md sm:max-w-md"
        showCloseButton
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="输入关键词搜索…"
            aria-label="全局搜索"
            autoFocus
            value={query}
            onValueChange={handleQueryChange}
          />
          <CommandList>
            {!keyword ? (
              <CommandEmpty className="text-muted-foreground">
                输入关键词搜索页面、供应商、库存物料、标准、合同发票、检测批次…
              </CommandEmpty>
            ) : loading && !hasResults ? (
              <CommandEmpty className="text-muted-foreground" aria-live="polite">
                搜索中…
              </CommandEmpty>
            ) : error ? (
              <CommandEmpty className="text-destructive" role="alert">
                {error}
              </CommandEmpty>
            ) : !hasResults ? (
              <CommandEmpty className="text-muted-foreground">
                没有找到与「{keyword}」相关的结果
              </CommandEmpty>
            ) : (
              groups
                .filter((group) => group.items.length > 0)
                .map((group) => (
                  <CommandGroup key={group.key} heading={group.label}>
                    {group.items.map((item) => (
                      <CommandItem
                        key={item.id}
                        value={item.id}
                        onSelect={() => go(item)}
                        className="flex-col items-start gap-0.5"
                      >
                        <span className="text-foreground text-sm leading-5">
                          {item.title}
                        </span>
                        {item.subtitle ? (
                          <span className="text-muted-foreground line-clamp-1 text-xs leading-4">
                            {item.subtitle}
                          </span>
                        ) : null}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ))
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  )
}
