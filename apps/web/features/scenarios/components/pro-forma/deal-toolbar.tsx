import { useId, useRef, useState, type KeyboardEvent } from "react"
import { cn } from "cn"

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import type { Deal } from "./data"
import { formatAmount, formatCompactMoney } from "./format"
import { DEAL_FIELDS, refusalOf } from "./form-schemas"
import type { ProForma } from "./model"
import { DotSeparator, INPUT_TONE } from "./value-faces"

type FieldKind = keyof typeof DEAL_FIELDS

const display = (value: number, kind: FieldKind) =>
  kind === "money"
    ? formatAmount(value)
    : kind === "percent"
      ? String(Number((value * 100).toFixed(2)))
      : String(value)

/**
 * One deal input. It commits on Enter or blur, through its field's schema
 * (form-schemas.ts): a value it refuses stays typed, marked invalid, and a
 * tooltip on the field says why, which a message under it would say by
 * moving the toolbar. Typing checks it again; Escape puts the deal's value
 * back.
 */
function DealField({
  label,
  prefix,
  suffix,
  kind,
  value,
  onCommit,
  className,
}: {
  label: string
  prefix: string
  suffix?: string
  kind: FieldKind
  value: number
  onCommit: (value: number) => void
  className?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The last refusal stays worded while its tooltip fades out.
  const [worded, setWorded] = useState(error)
  if (error !== null && error !== worded) setWorded(error)
  const errorId = useId()
  // Escape blurs too; the flag stops that blur from saving the draft.
  const cancelRef = useRef(false)
  // A focusing click would drop the caret mid value; select on its mouseup.
  const selectOnUpRef = useRef(false)

  const commit = () => {
    const text = draft
    if (cancelRef.current || text === null) {
      cancelRef.current = false
      setDraft(null)
      setError(null)
      return
    }
    const result = DEAL_FIELDS[kind].safeParse(text)
    if (!result.success) {
      setError(result.error.issues[0].message)
      return
    }
    setDraft(null)
    setError(null)
    onCommit(result.data)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      // A refused value keeps the focus, to be fixed where it was typed.
      const refusal = refusalOf(DEAL_FIELDS[kind], event.currentTarget.value)
      if (refusal) setError(refusal)
      else event.currentTarget.blur()
    }
    if (event.key === "Escape") {
      cancelRef.current = true
      event.currentTarget.blur()
    }
  }

  return (
    <Tooltip open={error !== null}>
      <TooltipTrigger
        render={<InputGroup className={cn("h-6 w-28", className)} />}
      >
        <InputGroupAddon className="text-xs text-muted-foreground">
          {prefix}
        </InputGroupAddon>
        <InputGroupInput
          aria-label={label}
          inputMode="decimal"
          value={draft ?? display(value, kind)}
          aria-invalid={error !== null}
          aria-describedby={error !== null ? errorId : undefined}
          className={cn(
            "text-right text-xs tabular-nums md:text-xs",
            INPUT_TONE
          )}
          onFocus={(event) => {
            // A refused value stays as typed until it is fixed or dropped.
            if (error === null)
              setDraft(
                kind === "money"
                  ? String(Math.round(value))
                  : display(value, kind)
              )
            selectOnUpRef.current = true
            const input = event.currentTarget
            requestAnimationFrame(() => input.select())
          }}
          onMouseUp={(event) => {
            if (!selectOnUpRef.current) return
            selectOnUpRef.current = false
            event.preventDefault()
            event.currentTarget.select()
          }}
          onChange={(event) => {
            setDraft(event.target.value)
            if (error !== null)
              setError(refusalOf(DEAL_FIELDS[kind], event.target.value))
          }}
          onBlur={commit}
          onKeyDown={onKeyDown}
        />
        {suffix && (
          <InputGroupAddon
            align="inline-end"
            className="text-xs text-muted-foreground"
          >
            {suffix}
          </InputGroupAddon>
        )}
      </TooltipTrigger>
      <TooltipContent id={errorId}>{worded}</TooltipContent>
    </Tooltip>
  )
}

export function DealToolbar({
  deal,
  model,
  onChange,
}: {
  deal: Deal
  model: ProForma
  onChange: (patch: Partial<Deal>) => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-(--frame-panel-header-px) py-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <DealField
          label="Purchase price"
          prefix="Price"
          kind="money"
          value={deal.price}
          className="w-32"
          onCommit={(price) => onChange({ price })}
        />
        <DealField
          label="Down payment percent"
          prefix="Down"
          suffix="%"
          kind="percent"
          value={deal.downPct}
          className="w-24"
          onCommit={(downPct) => onChange({ downPct })}
        />
        <DealField
          label="Closing costs"
          prefix="Closing"
          kind="money"
          value={deal.closing}
          onCommit={(closing) => onChange({ closing })}
        />
        <DealField
          label="Interest rate"
          prefix="Rate"
          suffix="%"
          kind="percent"
          value={deal.rate}
          className="w-24"
          onCommit={(rate) => onChange({ rate })}
        />
        <DealField
          label="Loan term in years"
          prefix="Term"
          suffix="yr"
          kind="years"
          value={deal.termYears}
          className="w-22"
          onCommit={(termYears) => onChange({ termYears })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
        <span>Loan</span>
        <span className="font-medium text-foreground tabular-nums">
          {formatCompactMoney(model.loan)}
        </span>
        <DotSeparator />
        <span>Cash In</span>
        <span className="font-medium text-foreground tabular-nums">
          {formatCompactMoney(model.cashInvested)}
        </span>
        <DotSeparator />
        <span>Payment</span>
        <span className="font-medium text-foreground tabular-nums">
          {formatAmount(model.payment)}/mo
        </span>
      </div>
    </div>
  )
}
