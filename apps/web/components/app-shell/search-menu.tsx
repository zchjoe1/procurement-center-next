"use client"

import { useEffect, useState } from "react"
import { SearchIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandInput,
  CommandList,
} from "@/components/ui/command"

// 顶栏全局搜索：图标按钮 + Cmd/Ctrl+K 打开。
//
// 2026-12-07 整改：原来是 Dialog + Input 手拼的搜索面板，现改为 shadcn Command
// （cmdk）。全局搜索面板本就是「命令面板」形态，ReUI 的 whenNotToUse 明确指向
// command 而不是 autocomplete；对话框、输入框、空态、键盘导航全部由组件提供。
//
// 行为与之前一致：能打开、能输入、Esc 关闭；**仍然没有结果源**（新版还没接全局
// 检索），空态如实写「尚未接入」。接上检索后在这里加 CommandList 的条目即可。
export function SearchMenu({
  variant = "icon",
  onOpen,
}: {
  /** icon：顶栏图标按钮；panel：手机导航面板顶部的整行搜索按钮。 */
  variant?: "icon" | "panel"
  /** 打开搜索面板前的回调（手机端用来先收起导航面板）。 */
  onOpen?: () => void
} = {}) {
  const [open, setOpen] = useState(false)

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

  // 点搜索：手机端先收起导航面板，再唤起同一个全局搜索面板（⌘K 路径不变）。
  const openSearch = () => {
    onOpen?.()
    setOpen(true)
  }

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
        onOpenChange={setOpen}
        title="全局搜索"
        description="搜索全站内容。"
        className="max-w-md sm:max-w-md"
        showCloseButton={false}
      >
        <Command>
          <CommandInput placeholder="输入关键词搜索…" aria-label="全局搜索" autoFocus />
          <CommandList>
            <CommandEmpty>全局搜索尚未接入内容</CommandEmpty>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  )
}
