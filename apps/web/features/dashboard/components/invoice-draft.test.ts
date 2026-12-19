import { describe, expect, it } from "vitest"
import * as z from "zod"

import { ORDERS, PLANS, STAGES_BY_STATUS } from "./data"
import {
  draftOf,
  initialsOf,
  invoiceFromDraft,
  invoiceSchema,
  NEW_INVOICE_DRAFT,
  nextInvoiceNumber,
  withStage,
  withStatus,
  type InvoiceDraft,
} from "./invoice-draft"

/** What the invoice form refuses, as it shows it: each field's first
 *  message. */
function refused(draft: InvoiceDraft) {
  const result = invoiceSchema.safeParse(draft)
  if (result.success) return {}
  const { fieldErrors } = z.flattenError(result.error)
  return Object.fromEntries(
    Object.entries(fieldErrors).map(([field, messages]) => [
      field,
      messages?.[0],
    ])
  )
}

describe("Invoice catalog", () => {
  // The form offers the catalog, so every seed invoice must be one it can
  // save back unchanged: a listed plan at its price, a stage its status allows.
  it("covers every seed invoice", () => {
    for (const order of ORDERS) {
      const plan = PLANS.find((option) => option.sku === order.sku)

      expect(plan?.product).toBe(order.product)
      expect(order.amount).toBe(order.quantity * (plan?.unitPrice ?? 0))
      expect(STAGES_BY_STATUS[order.status]).toContain(order.stage)
    }
  })

  it("saves a seed invoice's draft back as the same record", () => {
    for (const order of ORDERS) {
      expect(
        invoiceFromDraft(draftOf(order), { id: order.id, image: order.image })
      ).toEqual(order)
    }
  })

  // An unchanged seed invoice is never refused by its own form.
  it("accepts every seed invoice's draft", () => {
    for (const order of ORDERS) expect(refused(draftOf(order))).toEqual({})
  })
})

describe("Invoice draft", () => {
  it("asks for a name, a quantity and a percent", () => {
    expect(
      refused({
        ...NEW_INVOICE_DRAFT,
        customer: "  ",
        quantity: "1.5",
        progress: "120",
      })
    ).toEqual({
      customer: "Enter the customer's name.",
      quantity: "Enter a whole number from 1 to 999.",
      progress: "Enter a whole percent, 0 to 100.",
    })
    expect(
      refused({ ...NEW_INVOICE_DRAFT, customer: "Northwind Labs" })
    ).toEqual({})
  })

  it("measures the name as it saves and bounds the numbers", () => {
    const named = { ...NEW_INVOICE_DRAFT, customer: "Northwind Labs" }
    expect(refused({ ...named, customer: "x".repeat(61) })).toEqual({
      customer: "Keep the name to 60 characters.",
    })
    // Inner runs of spaces count once, as the name saves.
    expect(refused({ ...named, customer: `${"x ".repeat(30)}  ` })).toEqual({})
    for (const quantity of ["", "0", "1000", "-2", "two"])
      expect(refused({ ...named, quantity }), quantity).toEqual({
        quantity: "Enter a whole number from 1 to 999.",
      })
    for (const progress of ["", "-1", "101", "50.5"])
      expect(refused({ ...named, progress }), progress).toEqual({
        progress: "Enter a whole percent, 0 to 100.",
      })
    expect(refused({ ...named, quantity: "999", progress: "0" })).toEqual({})
    expect(
      invoiceSchema.parse({ ...named, customer: " Northwind  Labs " })
    ).toMatchObject({ customer: "Northwind Labs" })
  })

  it("holds a collected invoice to 100%", () => {
    const collected = withStatus(
      { ...NEW_INVOICE_DRAFT, customer: "Northwind Labs", progress: "40" },
      "Paid"
    )

    expect(collected).toMatchObject({ stage: "Collected", progress: "100" })
    expect(refused({ ...collected, progress: "90" })).toEqual({
      progress: "A collected invoice is 100% collected.",
    })
    // Not a percent at all, it is asked for one first.
    expect(refused({ ...collected, progress: "abc" })).toEqual({
      progress: "Enter a whole percent, 0 to 100.",
    })
    // Clearing keeps what was typed.
    expect(
      withStage({ ...collected, progress: "84" }, "Clearing")
    ).toMatchObject({ stage: "Clearing", progress: "84" })
  })

  it("prices the line and takes initials from the name", () => {
    const invoice = invoiceFromDraft(
      {
        ...NEW_INVOICE_DRAFT,
        customer: " Northwind  Labs ",
        sku: "SCALE-ANN",
        quantity: "3",
      },
      { id: "INV-8141", image: "" }
    )

    expect(invoice).toMatchObject({
      customer: "Northwind Labs",
      initials: "NL",
      product: "Scale Plan",
      amount: 9570,
    })
    expect(initialsOf("Acme")).toBe("AC")
  })

  it("numbers new invoices after the seed's highest", () => {
    expect(nextInvoiceNumber(ORDERS)).toBe(8141)
  })
})
