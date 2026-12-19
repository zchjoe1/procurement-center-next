import { useRef, useState } from "react"
import { Badge } from "@/components/reui/badge"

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
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import { type SavedView } from "./data"
import { UI_ICONS } from "./icons"
import {
  CRISP_CENTER,
  DEFAULT_SAVE_VIEW_LABELS,
  SaveViewDialog,
  type SaveViewDialogLabels,
} from "./save-view-dialog"

export type ViewsMenuLabels = {
  trigger: (name: string, edited: boolean) => string
  edited: string
  savedViews: string
  manage: string
  saveCurrent: string
  reset: string
  deleteView: string
  deleteTitle: string
  deleteDescriptionBefore: string
  deleteDescriptionAfter: string
  cancel: string
  deleteConfirm: string
  saveDialog: SaveViewDialogLabels
}

const DEFAULT_VIEWS_MENU_LABELS: ViewsMenuLabels = {
  trigger: (name, edited) => `View, ${name}${edited ? ", edited" : ""}`,
  edited: "Edited",
  savedViews: "Saved views",
  manage: "Manage",
  saveCurrent: "Save current view",
  reset: "Reset view",
  deleteView: "Delete view",
  deleteTitle: "Delete View?",
  deleteDescriptionBefore: "",
  deleteDescriptionAfter: " and its filters leave the views menu.",
  cancel: "Cancel",
  deleteConfirm: "Delete View",
  saveDialog: DEFAULT_SAVE_VIEW_LABELS,
}

export function ViewsMenu({
  views,
  activeView,
  edited,
  counts,
  onSelectView,
  onSaveView,
  onResetView,
  onDeleteView,
  labels,
}: {
  views: SavedView[]
  activeView: SavedView
  edited: boolean
  /** Events in the current range that each view's rules match. */
  counts: Map<string, number>
  onSelectView: (id: string) => void
  onSaveView: (name: string) => void
  onResetView: () => void
  onDeleteView: (view: SavedView) => void
  /** 菜单与对话框文案；不传则保持模板英文（台账页默认）。 */
  labels?: Partial<ViewsMenuLabels>
}) {
  const l: ViewsMenuLabels = {
    ...DEFAULT_VIEWS_MENU_LABELS,
    ...labels,
    saveDialog: {
      ...DEFAULT_VIEWS_MENU_LABELS.saveDialog,
      ...labels?.saveDialog,
    },
  }
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [saveOpen, setSaveOpen] = useState(false)
  // A fresh form per open, so a cancelled name never comes back.
  const [saveSeq, setSaveSeq] = useState(0)
  const [deleteOpen, setDeleteOpen] = useState(false)
  // Kept after closing, so the dialog copy holds through its exit.
  const [deleteTarget, setDeleteTarget] = useState<SavedView>(activeView)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              ref={triggerRef}
              type="button"
              variant="outline"
              aria-label={l.trigger(activeView.name, edited)}
              className="min-w-0"
            />
          }
        >
          {UI_ICONS.bookmark}
          <span className="max-w-36 truncate">{activeView.name}</span>
          {edited ? (
            <Badge variant="outline" radius="full">
              {l.edited}
            </Badge>
          ) : null}
          {UI_ICONS.chevronDown}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuRadioGroup
            aria-label={l.savedViews}
            value={activeView.id}
            onValueChange={(next) => onSelectView(String(next))}
          >
            <DropdownMenuLabel>{l.savedViews}</DropdownMenuLabel>
            {views.map((view) => (
              <DropdownMenuRadioItem key={view.id} value={view.id} closeOnClick>
                <span className="min-w-0 truncate">{view.name}</span>
                <span className="ms-auto text-xs text-muted-foreground tabular-nums">
                  {counts.get(view.id) ?? 0}
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup aria-label={l.manage}>
            <DropdownMenuLabel>{l.manage}</DropdownMenuLabel>
            <DropdownMenuItem
              disabled={!edited}
              onClick={() => {
                setSaveSeq((seq) => seq + 1)
                setSaveOpen(true)
              }}
            >
              {UI_ICONS.save}
              {l.saveCurrent}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!edited} onClick={onResetView}>
              {UI_ICONS.reset}
              {l.reset}
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              disabled={activeView.builtIn}
              onClick={() => {
                setDeleteTarget(activeView)
                setDeleteOpen(true)
              }}
            >
              {UI_ICONS.trash}
              {l.deleteView}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <SaveViewDialog
        formKey={saveSeq}
        open={saveOpen}
        onOpenChange={setSaveOpen}
        takenNames={views.map((view) => view.name)}
        returnFocus={triggerRef}
        labels={l.saveDialog}
        onSave={(name) => {
          onSaveView(name)
          setSaveOpen(false)
        }}
      />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent
          size="sm"
          className={CRISP_CENTER}
          finalFocus={() => triggerRef.current ?? true}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{l.deleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {l.deleteDescriptionBefore}
              <span className="font-medium text-foreground">
                {deleteTarget.name}
              </span>
              {l.deleteDescriptionAfter}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{l.cancel}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                onDeleteView(deleteTarget)
                setDeleteOpen(false)
              }}
            >
              {l.deleteConfirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
