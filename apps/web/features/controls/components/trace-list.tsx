import { type ReactNode } from "react"
import { cn } from "cn"

import { Marker, MarkerContent, MarkerIcon } from "@/components/ui/marker"

import { VERDICT_CONFIG, type Verdict } from "./data"
import { type TraceStage, type TraceStep } from "./firewall-engine"
import { plural } from "./firewall-format"
import { TRACE_GLYPHS, UI_ICONS, VERDICT_ICONS } from "./icons"
import { VerdictFace } from "./value-faces"

const STAGES: { stage: TraceStage; label: string }[] = [
  { stage: "lists", label: "Payee lists" },
  { stage: "rules", label: "Rules" },
  { stage: "protections", label: "Safeguards" },
  { stage: "default", label: "Default" },
]

const RESULT_TONE: Record<Verdict, string> = {
  blocked: "text-destructive",
  challenged: "text-warning",
  allowed: "text-success",
  logged: "text-info",
  passed: "text-muted-foreground",
}

const STATE_TEXT: Partial<Record<TraceStep["outcome"], string>> = {
  noMatch: "No match",
  disabled: "Disabled",
  off: "Off",
}

function glyphOf(step: TraceStep): { node: ReactNode; tone: string } {
  if (step.result && step.result !== "passed") {
    return { node: VERDICT_ICONS[step.result], tone: RESULT_TONE[step.result] }
  }
  if (step.result === "passed") {
    return { node: UI_ICONS.allow, tone: RESULT_TONE.passed }
  }
  if (step.outcome === "disabled") {
    return { node: TRACE_GLYPHS.disabled, tone: "text-muted-foreground" }
  }
  if (step.outcome === "off") {
    return { node: TRACE_GLYPHS.skipped, tone: "text-muted-foreground" }
  }
  return { node: TRACE_GLYPHS.noMatch, tone: "text-muted-foreground/70" }
}

/** One label line tall and pinned to the top, so a detail line keeps its
 *  glyph beside the label. */
function Glyph({ children, tone }: { children: ReactNode; tone: string }) {
  return (
    <MarkerIcon
      className={cn(
        "flex h-5 w-4 items-center justify-center self-start [&_svg:not([class*=size-])]:size-4",
        tone
      )}
    >
      {children}
    </MarkerIcon>
  )
}

function StepRow({ step }: { step: TraceStep }) {
  const glyph = glyphOf(step)
  const decided = step.outcome === "match" || step.outcome === "logged"
  return (
    <Marker className="items-start py-1.5">
      <Glyph tone={glyph.tone}>{glyph.node}</Glyph>
      <MarkerContent className="flex min-w-0 flex-1 flex-col gap-0.5 text-xs">
        <span className="flex min-h-5 min-w-0 flex-wrap items-center gap-x-2 gap-y-1 leading-5">
          <span
            className={cn(
              decided ? "font-medium text-foreground" : "text-muted-foreground",
              step.outcome === "disabled" && "line-through"
            )}
          >
            {step.label}
          </span>
          {decided && step.result && step.result !== "passed" ? (
            <VerdictFace verdict={step.result} />
          ) : null}
        </span>
        {decided && step.detail ? (
          <span className="min-w-0 text-xs leading-5 wrap-break-word text-muted-foreground">
            {step.detail}
          </span>
        ) : null}
      </MarkerContent>
      {!decided && STATE_TEXT[step.outcome] ? (
        <span className="flex h-5 shrink-0 items-center self-start text-xs text-muted-foreground">
          {STATE_TEXT[step.outcome]}
        </span>
      ) : null}
    </Marker>
  )
}

export function TraceList({ trace }: { trace: TraceStep[] }) {
  const skipped = trace.filter((step) => step.outcome === "skipped")
  const decisive = trace.find((step) => step.outcome === "match")
  const skippedRules = skipped.filter((step) => step.stage === "rules").length
  const skippedOther = skipped.length - skippedRules

  return (
    <div className="flex flex-col gap-4">
      {STAGES.map(({ stage, label }) => {
        const steps = trace.filter(
          (step) => step.stage === stage && step.outcome !== "skipped"
        )
        if (steps.length === 0) return null
        return (
          <section key={stage} className="flex min-w-0 flex-col gap-1">
            <h3 className="text-xs font-medium text-muted-foreground">
              {label}
            </h3>
            <div className="flex flex-col">
              {steps.map((step) => (
                <StepRow key={`${step.stage}-${step.key}`} step={step} />
              ))}
            </div>
          </section>
        )
      })}

      {skipped.length > 0 ? (
        <Marker className="items-start">
          <Glyph tone="text-muted-foreground/70">{TRACE_GLYPHS.skipped}</Glyph>
          <MarkerContent className="text-xs leading-5 text-muted-foreground">
            {[
              skippedRules > 0 ? plural(skippedRules, "rule") : null,
              skippedOther > 0 ? plural(skippedOther, "later check") : null,
            ]
              .filter(Boolean)
              .join(" and ")}{" "}
            skipped after{" "}
            {decisive
              ? `${decisive.label} ${VERDICT_CONFIG[decisive.result ?? "passed"].label.toLowerCase()} the action`
              : "the verdict"}
          </MarkerContent>
        </Marker>
      ) : null}
    </div>
  )
}
