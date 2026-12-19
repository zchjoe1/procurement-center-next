"use client"

import { useEffect } from "react"

import { Button } from "@/components/ui/button"

// The root error boundary. It must be a client component and it must accept
// `reset`, which re-renders the segment that threw. One boundary at the root is
// the minimum; add a nested `error.tsx` per route group so a failing page does
// not take the whole shell down with it.
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    // BACKEND: replace with your error reporter. In production Next only hands
    // this component a digest, not the message, so the console is the only
    // place the real cause appears locally.
    console.error(error)
  }, [error])

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-6 text-center">
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium tracking-widest text-muted-foreground uppercase">
          Error
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-balance">
          Something went wrong
        </h1>
        <p className="text-sm text-pretty text-muted-foreground">
          The page failed to render. Try again, and if it keeps happening the
          details are in the console.
        </p>
      </div>
      <Button onClick={reset}>Try again</Button>
    </main>
  )
}
