"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Trash2Icon } from "lucide-react"

import type { StandardDetail } from "./data"

/**
 * 标准详情删除操作（写操作第三个试点，仅 admin 可见；用户拍板不做编辑）。
 *
 * 删除走 DELETE /api/standards/[id]（引用计数防死链：共用原件不删）。
 * 用 ReUI/shadcn 原生 AlertDialog + Button，不改 block 内部；非 admin 不渲染。
 */
export function StandardWriteActions({ detail }: { detail: StandardDetail }) {
  const router = useRouter()
  const [isAdmin, setIsAdmin] = useState(false)
  const [delOpen, setDelOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { ok?: boolean; role?: string }) => setIsAdmin(Boolean(j.ok) && j.role === "admin"))
      .catch(() => setIsAdmin(false))
  }, [])

  if (!isAdmin) return null

  async function remove() {
    setBusy(true)
    try {
      const res = await fetch(`/api/standards/${detail.id}`, { method: "DELETE" })
      const data = (await res.json()) as { ok?: boolean; error?: string; docDeleted?: boolean }
      if (!res.ok || !data.ok) throw new Error(data.error || "删除失败")
      toast.success(data.docDeleted ? "标准与原件已删除" : "标准已删除（原件被其他标准共用，已保留）")
      setDelOpen(false)
      router.push("/ledger/standards")
      router.refresh()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "删除失败")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex justify-end px-1">
      <Button variant="destructive" size="sm" onClick={() => setDelOpen(true)}>
        <Trash2Icon className="size-3.5" aria-hidden="true" />
        删除
      </Button>

      <AlertDialog open={delOpen} onOpenChange={setDelOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>删除这条标准？</AlertDialogTitle>
            <AlertDialogDescription>
              将删除 <span className="text-foreground font-medium">{detail.materialName} {detail.standardNo}</span>。
              原件若被其他标准共用会保留，否则一并删除。此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove} disabled={busy}>
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
