import { useState, type ReactNode, type RefObject } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  createFilterQuery,
  createFilterRule,
} from "@/components/reui/filters/filters-query"
import { cn } from "cn"
import {
  Controller,
  useForm,
  useWatch,
  type ControllerFieldState,
} from "react-hook-form"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import { CRISP_CENTER } from "./confirm-dialog"
import {
  COUNTRIES,
  HTTP_METHODS,
  isCountryCode,
  isHttpMethod,
  isManagedListId,
  isPayeeId,
  isServiceId,
  MANAGED_LISTS,
  payeeName,
  PAYEES,
  REQUEST_TEMPLATES,
  SERVICES,
  THREAT_LABEL,
  type ThreatSignal,
  VERDICT_CONFIG,
} from "./data"
import type { FirewallActions } from "./firewall"
import {
  judge,
  type EngineState,
  type FirewallRequest,
} from "./firewall-engine"
import { simulatorSchema, type SimulatorInput } from "./form-schemas"
import { UI_ICONS } from "./icons"
import { FIELD_LABEL_LINE } from "./sheet-parts"
import { TraceList } from "./trace-list"
import { CountryFace, ServiceFace, VerdictFace } from "./value-faces"

/** The toggles at their own default size, 12px, not the small one's 10px
 *  (2026-11-17, the developer's request for standard type). Each is as wide
 *  as its label and the groups wrap: at 12px the signals need the room at
 *  the dialog's width, and on a phone both groups take a second row rather
 *  than clip "Reported accounts" or widen the dialog. */
const TOGGLE_ITEM = "flex-auto group-data-[spacing=0]/toggle-group:px-1.5"

type SimRequest = Omit<FirewallRequest, "id" | "seq" | "at">

/** Starting points drawn from the sampled actions, labelled for people. */
const PRESETS: { value: string; label: string; template: string }[] = [
  { value: "release", label: "Payment release", template: "release" },
  { value: "blocklisted", label: "Blocked payee", template: "blocklisted" },
  { value: "trusted", label: "Trusted payee", template: "trusted" },
  { value: "pull", label: "Bulk export", template: "pull" },
  { value: "large", label: "Large release", template: "large" },
  { value: "outsider", label: "Outside role change", template: "outsider" },
  { value: "office", label: "Office role change", template: "office" },
  { value: "duplicate", label: "Duplicate payment", template: "duplicate" },
]

const THREATS = Object.keys(THREAT_LABEL) as ThreatSignal[]

/** A condition a drafted rule opens with. */
const seed = (path: string, operator: string, value: unknown) =>
  createFilterRule({ id: `seed-${path}`, path: [path], operator, value })

/** The select's value for an action that pays no one. */
const NO_PAYEE = "none"

function fromTemplate(key: string): SimRequest {
  const template =
    REQUEST_TEMPLATES.find((item) => item.key === key) ?? REQUEST_TEMPLATES[0]
  return {
    ip: template.ips[0],
    country: template.countries[0],
    asn: template.asns[0],
    method: template.method,
    path: template.paths[0],
    service: template.service,
    userAgent: template.userAgents[0],
    botScore: template.botScore[1],
    rate: template.rate[1],
    payee: template.payees?.[0] ?? null,
    lists: template.lists ?? [],
    threats: template.threats ?? [],
  }
}

/** The form holds the two numbers as typed; the schema reads them back. */
const toValues = (request: SimRequest): SimulatorInput => ({
  ...request,
  botScore: String(request.botScore),
  rate: String(request.rate),
})

/** A labelled control in the two-column request form. */
function Cell({
  label,
  htmlFor,
  wide = false,
  fieldState,
  children,
}: {
  label: string
  htmlFor?: string
  wide?: boolean
  fieldState?: ControllerFieldState
  children: ReactNode
}) {
  return (
    <Field
      data-invalid={fieldState?.invalid}
      className={cn(wide && "sm:col-span-2")}
    >
      <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
      {children}
      {fieldState?.invalid && <FieldError errors={[fieldState.error]} />}
    </Field>
  )
}

export function SimulatorDialog({
  open,
  onOpenChange,
  engine,
  actions,
  returnFocusRef,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  engine: EngineState
  actions: FirewallActions
  returnFocusRef: RefObject<HTMLElement | null>
}) {
  const [preset, setPreset] = useState("tor")
  // React Hook Form with the schema's resolver, as every form in Margin.
  // The verdict follows the fields as they are typed, so they are checked on
  // every change, not first on Create Rule.
  const form = useForm({
    resolver: zodResolver(simulatorSchema),
    mode: "onChange",
    defaultValues: toValues(fromTemplate("blocklisted")),
  })
  const values = useWatch({ control: form.control })
  const parsed = simulatorSchema.safeParse(values)
  const request: SimRequest | null = parsed.success ? parsed.data : null
  const judgement = request
    ? judge({ ...request, id: "simulated", seq: -1, at: 0 }, engine)
    : null
  const verdict = judgement?.verdict ?? "passed"
  const ipInvalid = !simulatorSchema.shape.ip.safeParse(values.ip).success

  /** Drafts a rule from a tested action; reached only once it is valid. */
  function draftRule(tested: SimRequest) {
    onOpenChange(false)
    // A rule on who is paid where the action pays someone; on where it
    // came from otherwise.
    actions.newRule(returnFocusRef.current, {
      name: `Block ${tested.payee ? payeeName(tested.payee) : tested.ip}`,
      description: "Drafted from a test action",
      action: "block",
      query: createFilterQuery([
        tested.payee
          ? seed("payee", "is_any_of", [tested.payee])
          : seed("ip", "in_range", tested.ip),
        seed("path", "starts_with", tested.path.split("?")[0]),
      ]),
    })
  }

  const countryItems = COUNTRIES.map((country) => ({
    value: country.code,
    label: country.name,
  }))
  const serviceItems = SERVICES.map((service) => ({
    value: service.id,
    label: service.id,
  }))
  const methodItems = HTTP_METHODS.map((method) => ({
    value: method,
    label: method,
  }))
  const payeeItems = [
    { value: NO_PAYEE, label: "No payee" },
    ...PAYEES.map((payee) => ({ value: payee.id, label: payee.name })),
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          CRISP_CENTER,
          "flex max-h-[calc(100svh-2rem)] flex-col sm:max-w-4xl",
          FIELD_LABEL_LINE
        )}
        finalFocus={() => {
          const node = returnFocusRef.current
          return node?.isConnected ? node : true
        }}
      >
        <DialogHeader>
          <DialogTitle>Test Action</DialogTitle>
          <DialogDescription>
            Judged by the live rules, lists and safeguards. Nothing is logged.
          </DialogDescription>
        </DialogHeader>

        <div className="no-scrollbar grid min-h-0 flex-1 gap-6 overflow-y-auto md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <FieldGroup className="grid content-start gap-4 self-start sm:grid-cols-2 md:sticky md:top-0">
            <Cell label="Start from" htmlFor="devops-4-sim-preset" wide>
              <Select
                value={preset}
                items={PRESETS}
                onValueChange={(value) => {
                  const next = PRESETS.find((item) => item.value === value)
                  if (!next) return
                  setPreset(next.value)
                  form.reset(toValues(fromTemplate(next.template)))
                }}
              >
                <SelectTrigger id="devops-4-sim-preset" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectGroup>
                    {PRESETS.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Cell>

            <Controller
              name="ip"
              control={form.control}
              render={({ field, fieldState }) => (
                <Cell
                  label="Source IP"
                  htmlFor="devops-4-sim-ip"
                  fieldState={fieldState}
                >
                  <Input
                    {...field}
                    id="devops-4-sim-ip"
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={fieldState.invalid}
                    onChange={(event) =>
                      field.onChange(event.target.value.trim())
                    }
                  />
                </Cell>
              )}
            />
            <Controller
              name="country"
              control={form.control}
              render={({ field, fieldState }) => (
                <Cell
                  label="Country"
                  htmlFor="devops-4-sim-country"
                  fieldState={fieldState}
                >
                  <Select
                    name={field.name}
                    value={field.value}
                    items={countryItems}
                    onValueChange={(value) => {
                      if (isCountryCode(value)) field.onChange(value)
                    }}
                  >
                    <SelectTrigger
                      id="devops-4-sim-country"
                      aria-invalid={fieldState.invalid}
                      className="w-full"
                    >
                      <SelectValue>
                        {isCountryCode(field.value) ? (
                          <CountryFace code={field.value} />
                        ) : null}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent align="start" alignItemWithTrigger={false}>
                      <SelectGroup>
                        {COUNTRIES.map((country) => (
                          <SelectItem key={country.code} value={country.code}>
                            <CountryFace code={country.code} />
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Cell>
              )}
            />
            <Controller
              name="method"
              control={form.control}
              render={({ field, fieldState }) => (
                <Cell
                  label="Type"
                  htmlFor="devops-4-sim-method"
                  fieldState={fieldState}
                >
                  <Select
                    name={field.name}
                    value={field.value}
                    items={methodItems}
                    onValueChange={(value) => {
                      if (isHttpMethod(value)) field.onChange(value)
                    }}
                  >
                    <SelectTrigger
                      id="devops-4-sim-method"
                      aria-invalid={fieldState.invalid}
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="start" alignItemWithTrigger={false}>
                      <SelectGroup>
                        {HTTP_METHODS.map((method) => (
                          <SelectItem key={method} value={method}>
                            {method}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Cell>
              )}
            />
            <Controller
              name="service"
              control={form.control}
              render={({ field, fieldState }) => (
                <Cell
                  label="Entity"
                  htmlFor="devops-4-sim-service"
                  fieldState={fieldState}
                >
                  <Select
                    name={field.name}
                    value={field.value}
                    items={serviceItems}
                    onValueChange={(value) => {
                      if (isServiceId(value)) field.onChange(value)
                    }}
                  >
                    <SelectTrigger
                      id="devops-4-sim-service"
                      aria-invalid={fieldState.invalid}
                      className="w-full"
                    >
                      <SelectValue>
                        {isServiceId(field.value) ? (
                          <ServiceFace service={field.value} />
                        ) : null}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent align="start" alignItemWithTrigger={false}>
                      <SelectGroup>
                        {SERVICES.map((service) => (
                          <SelectItem key={service.id} value={service.id}>
                            <ServiceFace service={service.id} />
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Cell>
              )}
            />
            <Controller
              name="path"
              control={form.control}
              render={({ field, fieldState }) => (
                <Cell
                  label="Action"
                  htmlFor="devops-4-sim-path"
                  fieldState={fieldState}
                >
                  <Input
                    {...field}
                    id="devops-4-sim-path"
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={fieldState.invalid}
                  />
                </Cell>
              )}
            />
            <Controller
              name="payee"
              control={form.control}
              render={({ field, fieldState }) => (
                <Cell
                  label="Payee"
                  htmlFor="devops-4-sim-payee"
                  fieldState={fieldState}
                >
                  <Select
                    name={field.name}
                    value={field.value ?? NO_PAYEE}
                    items={payeeItems}
                    onValueChange={(value) =>
                      field.onChange(isPayeeId(value) ? value : null)
                    }
                  >
                    <SelectTrigger
                      id="devops-4-sim-payee"
                      aria-invalid={fieldState.invalid}
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="start" alignItemWithTrigger={false}>
                      <SelectGroup>
                        {payeeItems.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Cell>
              )}
            />
            <Controller
              name="userAgent"
              control={form.control}
              render={({ field, fieldState }) => (
                <Cell
                  label="Client"
                  htmlFor="devops-4-sim-agent"
                  wide
                  fieldState={fieldState}
                >
                  <Input
                    {...field}
                    id="devops-4-sim-agent"
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={fieldState.invalid}
                  />
                </Cell>
              )}
            />
            <Controller
              name="botScore"
              control={form.control}
              render={({ field, fieldState }) => (
                <Cell
                  label="Trust score"
                  htmlFor="devops-4-sim-bot"
                  fieldState={fieldState}
                >
                  <Input
                    {...field}
                    id="devops-4-sim-bot"
                    type="number"
                    inputMode="numeric"
                    className="tabular-nums"
                    aria-invalid={fieldState.invalid}
                  />
                </Cell>
              )}
            />
            <Controller
              name="rate"
              control={form.control}
              render={({ field, fieldState }) => (
                <Cell
                  label="Amount, USD"
                  htmlFor="devops-4-sim-rate"
                  fieldState={fieldState}
                >
                  <Input
                    {...field}
                    id="devops-4-sim-rate"
                    type="number"
                    inputMode="numeric"
                    className="tabular-nums"
                    aria-invalid={fieldState.invalid}
                  />
                </Cell>
              )}
            />
            <Controller
              name="lists"
              control={form.control}
              render={({ field, fieldState }) => (
                <Cell label="On managed lists" wide fieldState={fieldState}>
                  <ToggleGroup
                    multiple
                    value={field.value}
                    onValueChange={(value: string[]) =>
                      field.onChange(value.filter(isManagedListId))
                    }
                    variant="outline"
                    spacing={0}
                    aria-label="On managed lists"
                    className="w-full flex-wrap"
                  >
                    {MANAGED_LISTS.map((list) => (
                      <ToggleGroupItem
                        key={list.id}
                        value={list.id}
                        className={TOGGLE_ITEM}
                      >
                        {list.label}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </Cell>
              )}
            />
            <Controller
              name="threats"
              control={form.control}
              render={({ field, fieldState }) => (
                <Cell label="Anomaly signals" wide fieldState={fieldState}>
                  <ToggleGroup
                    multiple
                    value={field.value}
                    onValueChange={(value: string[]) =>
                      field.onChange(
                        THREATS.filter((threat) => value.includes(threat))
                      )
                    }
                    variant="outline"
                    spacing={0}
                    aria-label="Anomaly signals"
                    className="w-full flex-wrap"
                  >
                    {THREATS.map((threat) => (
                      <ToggleGroupItem
                        key={threat}
                        value={threat}
                        className={TOGGLE_ITEM}
                      >
                        {THREAT_LABEL[threat]}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </Cell>
              )}
            />
          </FieldGroup>

          <section
            aria-label="Result"
            className="flex min-w-0 flex-col gap-4 md:border-s md:ps-6"
          >
            <div aria-live="polite" className="flex flex-col gap-1.5">
              <h3 className="text-xs font-medium text-muted-foreground">
                Verdict
              </h3>
              {judgement && request ? (
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  {verdict === "passed" ? (
                    <span className="text-sm font-medium text-foreground">
                      Passed to {request.service}
                    </span>
                  ) : (
                    <>
                      <VerdictFace verdict={verdict} />
                      <span className="min-w-0 truncate text-sm font-medium text-foreground">
                        {`by ${judgement.matched?.label ?? VERDICT_CONFIG[verdict].label}`}
                      </span>
                    </>
                  )}
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">
                  {ipInvalid
                    ? "Enter a valid address to test."
                    : "Correct the marked fields to test."}
                </span>
              )}
            </div>
            {judgement ? <TraceList trace={judgement.trace} /> : null}
          </section>
        </div>

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>
            Close
          </DialogClose>
          {/* A refused field keeps the rule from being drafted and takes
              focus, so the button says why instead of sitting disabled. */}
          <Button
            type="button"
            onClick={(event) => void form.handleSubmit(draftRule)(event)}
          >
            {UI_ICONS.plus}
            Create Rule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
