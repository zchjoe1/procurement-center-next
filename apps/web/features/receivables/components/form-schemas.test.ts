import { describe, expect, it } from "vitest"
import * as z from "zod"

import { ALL_INVOICES, TODAY, type Invoice } from "./data"
import { addDays, formatMoney } from "./format"
import {
  callSchema,
  DESCRIPTION_MAX,
  disputeSchema,
  invoiceSchema,
  NOTE_MAX,
  paymentSchema,
} from "./form-schemas"
import { balanceOf, paidOf } from "./invoice-math"

const invoice = (id: string) => {
  const found = ALL_INVOICES.find((item) => item.id === id)
  if (!found) throw new Error(`No ${id} in the ledger`)
  return found
}

/** The first message on each refused field, as the form shows it; empty when
 *  the values pass. */
function refusals<S extends z.ZodType>(schema: S, values: unknown) {
  const result = schema.safeParse(values)
  if (result.success) return {}
  const fields: Record<string, string> = {}
  for (const issue of result.error.issues) {
    const key = issue.path.join(".")
    fields[key] ??= issue.message
  }
  return fields
}

const newInvoice = {
  customerId: "northwind",
  description: "Growth Plan, 2 seats",
  amount: 3260,
  currency: "USD",
  terms: 30,
  issued: TODAY,
  ownerId: "anika",
}

// INV-8088 is sent, disputed and part paid; INV-6560 is sent and unpaid.
const partPaid = invoice("inv-8088")
const unpaid = invoice("inv-6560")
const valuesOf = (item: Invoice) => ({
  customerId: item.customerId,
  description: item.description,
  amount: item.amount,
  currency: item.currency,
  terms: item.terms,
  issued: item.issued,
  ownerId: item.ownerId,
})

describe("invoiceSchema", () => {
  it("refuses a blank invoice on its customer, description and amount", () => {
    expect(
      refusals(invoiceSchema(null), {
        ...newInvoice,
        customerId: null,
        description: "  ",
        amount: null,
      })
    ).toEqual({
      customerId: "Pick the customer to bill.",
      description: "Say what the invoice is for.",
      amount: "Enter the amount.",
    })
  })

  it("trims the description and keeps it to its length", () => {
    const parsed = invoiceSchema(null).parse({
      ...newInvoice,
      description: "  Growth Plan, 2 seats  ",
    })
    expect(parsed.description).toBe("Growth Plan, 2 seats")
    expect(
      refusals(invoiceSchema(null), {
        ...newInvoice,
        description: "x".repeat(DESCRIPTION_MAX + 1),
      })
    ).toEqual({
      description: `Keep the description under ${DESCRIPTION_MAX} characters.`,
    })
  })

  it("sends a draft today or later, and dates a sent one by today", () => {
    expect(
      refusals(invoiceSchema(null), {
        ...newInvoice,
        issued: addDays(TODAY, -1),
      })
    ).toEqual({ issued: "Pick today or a later day." })
    expect(
      refusals(invoiceSchema(unpaid), {
        ...valuesOf(unpaid),
        issued: addDays(TODAY, 1),
      })
    ).toEqual({ issued: "Pick today or an earlier day." })
    expect(
      refusals(invoiceSchema(null), { ...newInvoice, issued: "2026-02-30" })
    ).toMatchObject({ issued: "Pick a valid day." })
  })

  it("bills at least what was paid or credited, in its currency", () => {
    const paid = paidOf(partPaid) + partPaid.credit
    expect(paid).toBeGreaterThan(0)
    expect(
      refusals(invoiceSchema(partPaid), {
        ...valuesOf(partPaid),
        amount: paid - 1,
      })
    ).toEqual({
      amount: `At least the ${formatMoney(paid, "USD")} already paid or credited.`,
    })
    expect(
      refusals(invoiceSchema(partPaid), { ...valuesOf(partPaid), amount: paid })
    ).toEqual({})
  })

  it("passes every open invoice as it stands", () => {
    for (const item of ALL_INVOICES.filter(
      (entry) => entry.state === "open" || entry.state === "draft"
    ))
      expect(refusals(invoiceSchema(item), valuesOf(item)), item.id).toEqual({})
  })
})

describe("paymentSchema", () => {
  const schema = paymentSchema(unpaid)
  const balance = balanceOf(unpaid)
  const valid = { amount: balance, day: TODAY, method: "bank" }

  it("records an amount up to what is owed", () => {
    expect(schema.parse(valid)).toEqual(valid)
    expect(refusals(schema, { ...valid, amount: null })).toEqual({
      amount: "Enter the amount received.",
    })
    expect(refusals(schema, { ...valid, amount: 0 })).toEqual({
      amount: "Enter the amount received.",
    })
    expect(refusals(schema, { ...valid, amount: balance + 1 })).toEqual({
      amount: `No more than the ${formatMoney(balance, unpaid.currency)} owed.`,
    })
  })

  it("dates it between the invoice's issue and today", () => {
    expect(
      refusals(schema, { ...valid, day: addDays(unpaid.issued, -1) })
    ).toEqual({ day: "Pick a day on or after the issue day." })
    expect(refusals(schema, { ...valid, day: unpaid.issued })).toEqual({})
    expect(refusals(schema, { ...valid, day: addDays(TODAY, 1) })).toEqual({
      day: "Pick today or an earlier day.",
    })
  })
})

describe("callSchema", () => {
  const valid = { outcome: "promised", day: addDays(TODAY, 3), note: "" }

  it("takes a promise to pay after today", () => {
    expect(refusals(callSchema, valid)).toEqual({})
    expect(refusals(callSchema, { ...valid, day: TODAY })).toEqual({
      day: "Pick a day after today.",
    })
    // The day is the promise's: another outcome keeps none.
    expect(
      refusals(callSchema, { ...valid, outcome: "noAnswer", day: TODAY })
    ).toEqual({})
  })

  it("asks a dispute what they question", () => {
    expect(
      refusals(callSchema, { ...valid, outcome: "disputed", note: "  ab  " })
    ).toEqual({ note: "Say what they question." })
    expect(
      callSchema.parse({ ...valid, outcome: "disputed", note: " Seats " }).note
    ).toBe("Seats")
  })

  it("keeps the note to its length", () => {
    expect(
      refusals(callSchema, { ...valid, note: "x".repeat(NOTE_MAX + 1) })
    ).toEqual({ note: `Keep the note under ${NOTE_MAX} characters.` })
  })
})

describe("disputeSchema", () => {
  const schema = disputeSchema(partPaid)
  const balance = balanceOf(partPaid)

  it("lets the amount stand with no credit", () => {
    expect(
      refusals(schema, { settlement: "stands", credit: null, note: "" })
    ).toEqual({})
  })

  it("credits some, and less than what is owed", () => {
    const credit = { settlement: "credit", note: "" }
    expect(refusals(schema, { ...credit, credit: null })).toEqual({
      credit: "Enter the credit.",
    })
    expect(refusals(schema, { ...credit, credit: balance })).toEqual({
      credit: `Less than the ${formatMoney(balance, partPaid.currency)} owed; void it instead.`,
    })
    expect(refusals(schema, { ...credit, credit: balance - 1 })).toEqual({})
  })

  it("keeps the note to its length", () => {
    expect(
      refusals(schema, {
        settlement: "stands",
        credit: null,
        note: "x".repeat(NOTE_MAX + 1),
      })
    ).toEqual({ note: `Keep the note under ${NOTE_MAX} characters.` })
  })
})
