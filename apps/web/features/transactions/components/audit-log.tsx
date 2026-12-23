"use client"

import { AuditLogBase, type AuditLogProps } from "./audit-log-base"
import { EventSheet } from "./event-sheet"

export function AuditLog(props: AuditLogProps = {}) {
  return <AuditLogBase {...props} SheetComponent={EventSheet} />
}
