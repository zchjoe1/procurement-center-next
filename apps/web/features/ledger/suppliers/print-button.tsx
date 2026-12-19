"use client"

import { Printer } from "lucide-react"

import { Button } from "@/components/ui/button"

/** 打印：交给浏览器原生打印（打印样式在 globals.css 的 @media print 里）。 */
export function PrintButton({ className }: { className?: string }) {
  return (
    <Button variant="outline" size="sm" className={className} onClick={() => window.print()}>
      <Printer className="size-3.5" aria-hidden="true" />
      打印
    </Button>
  )
}
