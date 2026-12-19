"use client"

import { useEffect, useState } from "react"

import { MembersGrid } from "./components/members-grid"

export function Page() {
  const [isReady, setIsReady] = useState(false)

  useEffect(() => setIsReady(true), [])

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
