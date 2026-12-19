import { NodeToolbar, Position } from "@xyflow/react"

import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
} from "@/components/ui/context-menu"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { IconPlaceholder } from "./icon-placeholder"

import { SOURCE_LABEL, type SourceKey } from "./data"
import { useMapActions } from "./map-actions"

type NodeActionsProps = {
  id: string
  title: string
  selected: boolean
  deletable: boolean
  /** An input metric can be made the north star; nothing else can. */
  promotable?: boolean
  /** Work is tracked somewhere; the menu is the way out to it. */
  source?: SourceKey
}

/**
 * The same three actions on every node kind, as a toolbar on selection and as
 * a context menu, so no object on the map is reachable only by Backspace.
 */
export function NodeToolbarActions({
  id,
  title,
  selected,
  deletable,
  promotable,
}: NodeActionsProps) {
  const actions = useMapActions()

  return (
    <NodeToolbar isVisible={selected} position={Position.Top} offset={8}>
      <TooltipProvider delay={300}>
        {/* A double click on a button must not bubble up and open the panel. */}
        <ButtonGroup onDoubleClick={(event) => event.stopPropagation()}>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={`Open ${title}`}
                  onClick={() => actions.inspect(id)}
                />
              }
            >
              <IconPlaceholder
                lucide="PencilIcon"
                tabler="IconPencil"
                hugeicons="PenIcon"
                phosphor="PencilIcon"
                remixicon="RiPencilLine"
                aria-hidden="true"
              />
            </TooltipTrigger>
            <TooltipContent>Open</TooltipContent>
          </Tooltip>
          {promotable ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={`Make ${title} the north star`}
                    onClick={() => actions.promote(id)}
                  />
                }
              >
                <IconPlaceholder
                  lucide="TargetIcon"
                  tabler="IconTarget"
                  hugeicons="Target01Icon"
                  phosphor="TargetIcon"
                  remixicon="RiFocus3Line"
                  aria-hidden="true"
                />
              </TooltipTrigger>
              <TooltipContent>Make north star</TooltipContent>
            </Tooltip>
          ) : null}
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={`Duplicate ${title}`}
                  onClick={() => actions.duplicate(id)}
                />
              }
            >
              <IconPlaceholder
                lucide="CopyIcon"
                tabler="IconCopy"
                hugeicons="Copy01Icon"
                phosphor="CopyIcon"
                remixicon="RiFileCopyLine"
                aria-hidden="true"
              />
            </TooltipTrigger>
            <TooltipContent>Duplicate</TooltipContent>
          </Tooltip>
          {deletable ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={`Delete ${title}`}
                    onClick={() => actions.remove(id)}
                  />
                }
              >
                <IconPlaceholder
                  lucide="Trash2Icon"
                  tabler="IconTrash"
                  hugeicons="Delete02Icon"
                  phosphor="TrashIcon"
                  remixicon="RiDeleteBinLine"
                  aria-hidden="true"
                />
              </TooltipTrigger>
              <TooltipContent>Delete</TooltipContent>
            </Tooltip>
          ) : null}
        </ButtonGroup>
      </TooltipProvider>
    </NodeToolbar>
  )
}

/** The context menu twin of the toolbar, in the same order. */
export function NodeMenuItems({
  id,
  deletable,
  promotable,
  source,
}: Omit<NodeActionsProps, "selected" | "title">) {
  const actions = useMapActions()

  return (
    <ContextMenuContent className="w-52">
      {/* The menu item sizes its own glyph, which a link beside 12px card text
          could not do without towering over it. */}
      {source ? (
        <ContextMenuItem render={<a href="#" />}>
          <IconPlaceholder
            lucide="ExternalLinkIcon"
            tabler="IconExternalLink"
            hugeicons="LinkSquare01Icon"
            phosphor="ArrowSquareOutIcon"
            remixicon="RiExternalLinkLine"
            aria-hidden="true"
          />
          Open in {SOURCE_LABEL[source]}
        </ContextMenuItem>
      ) : null}
      <ContextMenuItem onClick={() => actions.inspect(id)}>
        <IconPlaceholder
          lucide="PencilIcon"
          tabler="IconPencil"
          hugeicons="PenIcon"
          phosphor="PencilIcon"
          remixicon="RiPencilLine"
          aria-hidden="true"
        />
        Open details
      </ContextMenuItem>
      {promotable ? (
        <ContextMenuItem onClick={() => actions.promote(id)}>
          <IconPlaceholder
            lucide="TargetIcon"
            tabler="IconTarget"
            hugeicons="Target01Icon"
            phosphor="TargetIcon"
            remixicon="RiFocus3Line"
            aria-hidden="true"
          />
          Make north star
        </ContextMenuItem>
      ) : null}
      <ContextMenuSeparator />
      <ContextMenuItem onClick={() => actions.duplicate(id)}>
        <IconPlaceholder
          lucide="CopyIcon"
          tabler="IconCopy"
          hugeicons="Copy01Icon"
          phosphor="CopyIcon"
          remixicon="RiFileCopyLine"
          aria-hidden="true"
        />
        Duplicate
      </ContextMenuItem>
      {deletable ? <ContextMenuSeparator /> : null}
      {deletable ? (
        <ContextMenuItem
          variant="destructive"
          onClick={() => actions.remove(id)}
        >
          <IconPlaceholder
            lucide="Trash2Icon"
            tabler="IconTrash"
            hugeicons="Delete02Icon"
            phosphor="TrashIcon"
            remixicon="RiDeleteBinLine"
            aria-hidden="true"
          />
          Delete
        </ContextMenuItem>
      ) : null}
    </ContextMenuContent>
  )
}