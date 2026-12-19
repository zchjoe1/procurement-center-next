"use client"

import type { ReactNode } from "react"

export interface CardData {
  icon: ReactNode
  iconBg: string
  value: string | number
  label: string
  info: ReactNode
}
