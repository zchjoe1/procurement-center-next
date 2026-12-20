/**
 * KPI 卡语义色调，沿用收付款汇总卡的 `CARD_TONES` 写法：
 * 卡底 5% 淡色 + 30% 边框 + 语义墨色。页面四卡与抽屉三卡共用。
 */
export type KpiTone = "info" | "warning" | "success" | "destructive" | "muted"

export const KPI_TONE: Record<
  KpiTone,
  { panel: string; tile: string; ink: string }
> = {
  info: {
    panel: "border-info/30 bg-info/5 dark:bg-info/8",
    tile: "text-info",
    ink: "text-info-foreground dark:text-info",
  },
  warning: {
    panel: "border-warning/30 bg-warning/5 dark:bg-warning/8",
    tile: "text-warning",
    ink: "text-warning-foreground dark:text-warning",
  },
  success: {
    panel: "border-success/30 bg-success/5 dark:bg-success/8",
    tile: "text-success",
    ink: "text-success-foreground dark:text-success",
  },
  destructive: {
    panel: "border-destructive/30 bg-destructive/5 dark:bg-destructive/8",
    tile: "text-destructive",
    ink: "text-destructive-foreground dark:text-destructive",
  },
  muted: {
    panel: "border-border bg-muted/40",
    tile: "text-muted-foreground",
    ink: "text-foreground",
  },
}
