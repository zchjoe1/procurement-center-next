import { NodeToolbar, Position } from "@xyflow/react"
import {
  CopyIcon,
  ExternalLinkIcon,
  PencilIcon,
  TargetIcon,
  Trash2Icon,
} from "lucide-react"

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
  /** A read-only card only offers Open when it can actually expand. */
  openable?: boolean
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
  openable,
}: NodeActionsProps) {
  const actions = useMapActions()
  const readOnly = actions.readOnly ?? false
  const canOpen = !readOnly || openable !== false

  if (!canOpen) return null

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
              <PencilIcon aria-hidden="true" />
            </TooltipTrigger>
            <TooltipContent>Open</TooltipContent>
          </Tooltip>
          {!readOnly && promotable ? (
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
                <TargetIcon aria-hidden="true" />
              </TooltipTrigger>
              <TooltipContent>Make north star</TooltipContent>
            </Tooltip>
          ) : null}
          {!readOnly ? (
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
                <CopyIcon aria-hidden="true" />
              </TooltipTrigger>
              <TooltipContent>Duplicate</TooltipContent>
            </Tooltip>
          ) : null}
          {!readOnly && deletable ? (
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
                <Trash2Icon aria-hidden="true" />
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
  openable,
}: Omit<NodeActionsProps, "selected" | "title">) {
  const actions = useMapActions()
  const readOnly = actions.readOnly ?? false
  const canOpen = !readOnly || openable !== false

  if (!canOpen) return null

  return (
    <ContextMenuContent className="w-52">
      {/* The menu item sizes its own glyph, which a link beside 12px card text
          could not do without towering over it. */}
      {!readOnly && source ? (
        <ContextMenuItem render={<a href="#" />}>
          <ExternalLinkIcon aria-hidden="true" />
          Open in {SOURCE_LABEL[source]}
        </ContextMenuItem>
      ) : null}
      <ContextMenuItem onClick={() => actions.inspect(id)}>
        <PencilIcon aria-hidden="true" />
        Open details
      </ContextMenuItem>
      {!readOnly && promotable ? (
        <ContextMenuItem onClick={() => actions.promote(id)}>
          <TargetIcon aria-hidden="true" />
          Make north star
        </ContextMenuItem>
      ) : null}
      {!readOnly ? (
        <>
          <ContextMenuSeparator />
          <ContextMenuItem onClick={() => actions.duplicate(id)}>
            <CopyIcon aria-hidden="true" />
            Duplicate
          </ContextMenuItem>
          {deletable ? <ContextMenuSeparator /> : null}
          {deletable ? (
            <ContextMenuItem
              variant="destructive"
              onClick={() => actions.remove(id)}
            >
              <Trash2Icon aria-hidden="true" />
              Delete
            </ContextMenuItem>
          ) : null}
        </>
      ) : null}
    </ContextMenuContent>
  )
}
