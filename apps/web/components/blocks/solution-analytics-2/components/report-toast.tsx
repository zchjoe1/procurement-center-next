import { toast } from "sonner"

import { Button } from "@/components/ui/button"

export type ReportToastHandler = (title: string, description: string) => void

export function showReportToast(title: string, description: string) {
  toast.custom((id) => (
    <div className="bg-popover text-popover-foreground border-border flex w-[356px] flex-col gap-3 rounded-md border p-4 shadow-lg">
      <div className="flex items-start gap-2">
        <span
          className="mt-1 flex size-2 shrink-0 rounded-full bg-sky-500"
          aria-hidden="true"
        />
        <div className="flex flex-1 flex-col gap-1">
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-muted-foreground text-sm leading-relaxed text-pretty">
            {description}
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button size="xs" variant="outline" onClick={() => toast.dismiss(id)}>
          Done
        </Button>
      </div>
    </div>
  ))
}