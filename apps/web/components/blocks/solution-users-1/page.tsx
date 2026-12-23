"use client"

import { useSyncExternalStore } from "react"

import { MembersGrid } from "./components/members-grid"

const emptySubscribe = () => () => {}

export function Page() {
  const isReady = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )

  return (
    <div className="@container mx-auto flex w-full max-w-7xl flex-col items-start">
      {isReady ? (
        <MembersGrid />
      ) : (
        <div className="bg-background min-h-64 w-full" aria-hidden="true" />
      )}
    </div>
  )
}
