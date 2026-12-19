import { Button } from "@/components/ui/button"
import { IconPlaceholder } from "./icon-placeholder"

interface LedgerSelectionBarProps {
  selectedCount: number
  onExport: () => void
  onClear: () => void
}

export function LedgerSelectionBar({
  selectedCount,
  onExport,
  onClear,
}: LedgerSelectionBarProps) {
  return (
    <div className="bg-muted/25 flex flex-col gap-3 px-(--frame-panel-px) py-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-medium">
          已选 {selectedCount} 条标准
        </span>
        <span className="text-muted-foreground text-xs">
          可导出所选标准的清单（CSV），含材料、编号、分类、牌号与状态。
        </span>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" onClick={onExport}>
          <IconPlaceholder
            lucide="DownloadIcon"
            tabler="IconDownload"
            hugeicons="Download01Icon"
            phosphor="DownloadIcon"
            remixicon="RiDownloadLine"
            data-icon="inline-start"
            aria-hidden="true"
          />
          导出所选清单
        </Button>

        <Button type="button" size="sm" variant="ghost" onClick={onClear}>
          清除选择
        </Button>
      </div>
    </div>
  )
}
