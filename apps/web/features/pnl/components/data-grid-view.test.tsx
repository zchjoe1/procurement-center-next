import { readdirSync, readFileSync } from "node:fs"

import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderToString } from "react-dom/server"
import { Toaster } from "sonner"
import { describe, expect, it } from "vitest"

import { requestOpen } from "@/components/app-shell/open-requests"

import {
  MARGIN_ROWS,
  MONTHS,
  OWNER_BY_ID,
  SECTION_BY_ID,
  SECTIONS,
} from "./data"
import { DataGridView } from "./data-grid-view"

// The grid's scroll area settles in an effect after mount; the async act lets
// it, so no state update lands outside a test's await. The Toaster is the
// app layout's, mounted here so a test can read a toast and press its Undo.
async function renderStatement() {
  const user = userEvent.setup()
  await act(async () => {
    render(
      <>
        <DataGridView />
        <Toaster />
      </>
    )
  })
  return { user }
}

const ownerOf = (section: "revenue" | "marketing") =>
  OWNER_BY_ID.get(SECTION_BY_ID.get(section)!.ownerId)!.name

/** Sonner keeps earlier tests' toasts, so Undo is pressed in a toast's own. */
async function undoToast(
  user: ReturnType<typeof userEvent.setup>,
  description: string
) {
  const toast = (await screen.findByText(description)).closest<HTMLElement>(
    "[data-sonner-toast]"
  )!
  await user.click(within(toast).getByRole("button", { name: "Undo" }))
}

/** A refused control: marked invalid, as is the Field around it. */
function expectRefused(control: HTMLElement) {
  expect(control).toHaveAttribute("aria-invalid", "true")
  expect(control.closest('[data-slot="field"]')).toHaveAttribute(
    "data-invalid",
    "true"
  )
}

function expectAccepted(control: HTMLElement) {
  expect(control).not.toHaveAttribute("aria-invalid", "true")
  expect(control.closest('[data-slot="field"]')).not.toHaveAttribute(
    "data-invalid",
    "true"
  )
}

/** Opens New Line and hands back its sheet. */
async function openNewLine(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "New Line" }))
  return screen.findByRole("dialog")
}

describe("DataGridView", () => {
  // The tools sit at the header's right edge by their own width, so on a
  // slow device the search stepped left as the rest arrived. They show once
  // the marker that ends them is in the document.
  it("holds the header's tools until the last has arrived", async () => {
    await renderStatement()

    const tools = screen.getByRole("button", { name: "New Line" })
      .parentElement as HTMLElement
    expect(tools.className).toContain(
      "[&:not(:has(>[data-tools-end]))]:invisible"
    )
    expect(tools.lastElementChild).toHaveAttribute("data-tools-end")
    expect(tools.lastElementChild).toHaveAttribute("hidden")
  })

  // The chart's readout sits at its cell's foot by its own height, so on a
  // slow device the headline stepped up as the gauge's scale arrived (sixth
  // stability audit, 2026-11-17).
  it("holds the chart's readout until its gauge has arrived", async () => {
    await renderStatement()

    const readout = document
      .querySelector(".text-2xl\\/6.tracking-tight")
      ?.closest(".absolute") as HTMLElement
    expect(readout.className).toContain(
      "[&:not(:has(>[data-readout-end]))]:invisible"
    )
    expect(readout.lastElementChild).toHaveAttribute("data-readout-end")
    expect(readout.lastElementChild).toHaveAttribute("hidden")
  })

  it("names the statement and its period", async () => {
    await renderStatement()

    expect(screen.getByText("P&L Outlook")).toBeInTheDocument()
    expect(
      screen.getByText("FY 2026 in $ thousands, closed through September")
    ).toBeInTheDocument()
  })

  it("lists every section and margin row of the statement, in a grid", async () => {
    await renderStatement()

    const grid = screen.getByRole("grid")
    for (const { label } of [...SECTIONS, ...MARGIN_ROWS]) {
      expect(within(grid).getAllByText(label).length).toBeGreaterThan(0)
    }
  })

  it("heads a column for each month of the year", async () => {
    await renderStatement()

    const grid = screen.getByRole("grid")
    for (const month of MONTHS) {
      expect(within(grid).getAllByText(month).length).toBeGreaterThan(0)
    }
  })
})

describe("DataGridView lines: add, view, edit", () => {
  it("opens New Line as a form on the statement's top section", async () => {
    const { user } = await renderStatement()

    const sheet = await openNewLine(user)

    expect(
      within(sheet).getByRole("heading", { name: "New Line" })
    ).toBeInTheDocument()
    expect(within(sheet).getByLabelText("Name")).toHaveFocus()
    expect(
      within(sheet).getByRole("combobox", { name: "Section" })
    ).toHaveTextContent("Net Revenue")
    expect(
      within(sheet).getByRole("combobox", { name: "Owner" })
    ).toHaveTextContent(ownerOf("revenue"))
    for (const month of ["October", "November", "December"]) {
      expect(within(sheet).getByLabelText(month)).toHaveValue("")
    }
  })

  it("refuses a New Line with no name or forecast, on its first bad field", async () => {
    const { user } = await renderStatement()
    const sheet = await openNewLine(user)

    await user.click(within(sheet).getByRole("button", { name: "Add Line" }))

    expect(within(sheet).getByText("Name the line.")).toBeInTheDocument()
    expect(within(sheet).getAllByText("Enter $k, 0 or more.")).toHaveLength(3)
    expect(within(sheet).getByLabelText("Name")).toHaveFocus()
    expect(document.querySelector('tr[data-row-id^="custom-"]')).toBeNull()
    for (const label of ["Name", "October", "November", "December"]) {
      expectRefused(within(sheet).getByLabelText(label))
    }

    // Fixed, each message goes as its field is typed in.
    await user.type(within(sheet).getByLabelText("Name"), "Enterprise Plan")
    expect(within(sheet).queryByText("Name the line.")).toBeNull()
    expectAccepted(within(sheet).getByLabelText("Name"))
    await user.type(within(sheet).getByLabelText("October"), "12")
    expect(within(sheet).getAllByText("Enter $k, 0 or more.")).toHaveLength(2)
  })

  it("refuses a long name and bad months on an edit, on the first, and keeps the line", async () => {
    const { user } = await renderStatement()
    await user.click(screen.getByRole("button", { name: "Growth Plan" }))
    const sheet = await screen.findByRole("dialog")
    await user.click(within(sheet).getByRole("button", { name: "Edit Line" }))

    const name = within(sheet).getByLabelText("Name")
    const october = within(sheet).getByLabelText("October")
    const november = within(sheet).getByLabelText("November")
    await user.clear(name)
    await user.click(name)
    await user.paste("x".repeat(61))
    await user.clear(october)
    await user.type(october, "lots")
    await user.clear(november)
    await user.type(november, "100000")
    await user.click(within(sheet).getByRole("button", { name: "Save Line" }))

    expect(
      within(sheet).getByText("Keep the name under 60 characters.")
    ).toBeInTheDocument()
    expect(within(sheet).getByText("Enter $k, 0 or more.")).toBeInTheDocument()
    expect(
      within(sheet).getByText("Enter $k up to 99,999.")
    ).toBeInTheDocument()
    for (const field of [name, october, november]) expectRefused(field)
    expect(name).toHaveFocus()
    // Still the form, and the line as it was.
    expect(
      within(sheet).getByRole("heading", { name: "Edit Line" })
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole("grid", { hidden: true })).getByRole("button", {
        name: "Growth Plan",
        hidden: true,
      })
    ).toBeInTheDocument()

    // With the name fixed, focus goes to the first month still refused.
    await user.clear(name)
    await user.type(name, "Growth Plan Plus")
    expect(
      within(sheet).queryByText("Keep the name under 60 characters.")
    ).toBeNull()
    await user.click(within(sheet).getByRole("button", { name: "Save Line" }))
    expect(october).toHaveFocus()

    await user.clear(october)
    await user.type(october, "40")
    await user.clear(november)
    await user.type(november, "45")
    expect(within(sheet).queryByText("Enter $k up to 99,999.")).toBeNull()
    await user.click(within(sheet).getByRole("button", { name: "Save Line" }))

    expect(
      within(sheet).getByRole("heading", { name: "Growth Plan Plus" })
    ).toBeInTheDocument()
  })

  it("hands a new line its section's owner until one is picked", async () => {
    const { user } = await renderStatement()
    const sheet = await openNewLine(user)

    await user.click(within(sheet).getByRole("combobox", { name: "Section" }))
    await user.click(await screen.findByRole("option", { name: "Marketing" }))

    expect(
      within(sheet).getByRole("combobox", { name: "Owner" })
    ).toHaveTextContent(ownerOf("marketing"))
    // Only a revenue line can come off revenue.
    expect(within(sheet).queryByRole("switch")).toBeNull()
  })

  it("adds the line to its section, closes on the grid and can undo", async () => {
    const { user } = await renderStatement()
    const sheet = await openNewLine(user)

    await user.type(within(sheet).getByLabelText("Name"), "Enterprise Plan")
    await user.type(within(sheet).getByLabelText("October"), "12")
    await user.type(within(sheet).getByLabelText("November"), "18")
    await user.type(within(sheet).getByLabelText("December"), "24")
    await user.click(within(sheet).getByRole("button", { name: "Add Line" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    const row = within(screen.getByRole("grid"))
      .getByRole("button", { name: "Enterprise Plan" })
      .closest("tr")!
    // Last in Net Revenue, after the seed's five plans.
    expect(row.previousElementSibling).toHaveTextContent("Scale Plan")
    const month = (id: string) =>
      row.querySelector(`td[data-col-id="${id}"] [data-cell-value]`)
    expect(month("m9")).toHaveTextContent("12")
    expect(month("m10")).toHaveTextContent("18")
    expect(month("m11")).toHaveTextContent("24")
    // The row that was added takes the focus the form held.
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Actions for Enterprise Plan" })
      ).toHaveFocus()
    )

    await undoToast(user, "Enterprise Plan joins Net Revenue.")
    expect(
      within(screen.getByRole("grid")).queryByRole("button", {
        name: "Enterprise Plan",
      })
    ).toBeNull()
  })

  it("returns to New Line when its form is cancelled", async () => {
    const { user } = await renderStatement()
    const sheet = await openNewLine(user)

    await user.click(within(sheet).getByRole("button", { name: "Cancel" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "New Line" })).toHaveFocus()
    )
  })

  it("views a line from its name and edits it in the same sheet", async () => {
    const { user } = await renderStatement()

    await user.click(screen.getByRole("button", { name: "Growth Plan" }))
    const sheet = await screen.findByRole("dialog")
    expect(
      within(sheet).getByRole("heading", { name: "Growth Plan" })
    ).toBeInTheDocument()
    expect(
      within(sheet).getByRole("tab", { name: "Overview" })
    ).toHaveAttribute("aria-selected", "true")

    await user.click(within(sheet).getByRole("button", { name: "Edit Line" }))
    expect(
      within(sheet).getByRole("heading", { name: "Edit Line" })
    ).toBeInTheDocument()
    const name = within(sheet).getByLabelText("Name")
    expect(name).toHaveValue("Growth Plan")
    await user.type(name, " Plus")
    await user.click(within(sheet).getByRole("button", { name: "Save Line" }))

    // Saved, the sheet is the line's view again, under its new name.
    expect(
      within(sheet).getByRole("heading", { name: "Growth Plan Plus" })
    ).toBeInTheDocument()
    // The open sheet hides the page behind it from the accessibility tree.
    expect(
      within(screen.getByRole("grid", { hidden: true })).getByRole("button", {
        name: "Growth Plan Plus",
        hidden: true,
      })
    ).toBeInTheDocument()
  })

  it("removes a line from its view after the confirm, and Undo puts it back", async () => {
    const { user } = await renderStatement()
    const lineButton = () =>
      within(screen.getByRole("grid")).queryByRole("button", {
        name: "Starter Plan",
      })

    await user.click(lineButton()!)
    const sheet = await screen.findByRole("dialog")
    await user.click(within(sheet).getByRole("button", { name: "Remove Line" }))
    const confirm = await screen.findByRole("alertdialog")
    expect(within(confirm).getByText("Starter Plan")).toBeInTheDocument()
    await user.click(
      within(confirm).getByRole("button", { name: "Remove Line" })
    )

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    expect(lineButton()).toBeNull()

    await undoToast(user, "Starter Plan left the statement.")
    // Back between its neighbours, not at the section's end.
    const row = lineButton()!.closest("tr")!
    expect(row.previousElementSibling).toHaveTextContent("Growth Plan")
    expect(row.nextElementSibling).toHaveTextContent("Onboarding Pack")
  })
})

describe("DataGridView notes and row names: refusals", () => {
  it("refuses an empty or long note, on the note, and adds it once fixed", async () => {
    const { user } = await renderStatement()
    await user.click(screen.getByRole("button", { name: "Growth Plan" }))
    const sheet = await screen.findByRole("dialog")
    await user.click(within(sheet).getByRole("tab", { name: /Notes/ }))
    const notes = () => within(sheet).queryAllByRole("listitem").length
    const before = notes()
    const note = within(sheet).getByLabelText("Note")
    const add = within(sheet).getByRole("button", { name: "Add Note" })

    await user.click(add)
    expect(
      within(sheet).getByText("Write what moved the month.")
    ).toBeInTheDocument()
    expectRefused(note)
    expect(note).toHaveFocus()
    expect(notes()).toBe(before)

    await user.paste("x".repeat(501))
    expect(within(sheet).queryByText("Write what moved the month.")).toBeNull()
    await user.click(add)
    expect(
      within(sheet).getByText("Keep the note under 500 characters.")
    ).toBeInTheDocument()
    expect(note).toHaveFocus()
    expect(notes()).toBe(before)

    await user.clear(note)
    await user.type(note, "  A one-off renewal.  ")
    expect(
      within(sheet).queryByText("Keep the note under 500 characters.")
    ).toBeNull()
    expectAccepted(note)
    await user.click(add)

    expect(notes()).toBe(before + 1)
    expect(within(sheet).getByText("A one-off renewal.")).toBeInTheDocument()
    expect(note).toHaveValue("")
    expectAccepted(note)
  })

  it("keeps a row's name editor open on a long name, says why, and names the line once fixed", async () => {
    const { user } = await renderStatement()

    await user.click(
      screen.getByRole("button", { name: "Add line to Net Revenue" })
    )
    const editor = await screen.findByRole("textbox", {
      name: "New line name",
    })
    await waitFor(() => expect(editor).toHaveFocus())
    await user.paste("x".repeat(61))
    await user.keyboard("{Enter}")

    // Refused: the editor stays, marked, its message a tooltip it names.
    expect(editor).toBeInTheDocument()
    expect(editor).toHaveFocus()
    expect(editor).toHaveAttribute("aria-invalid", "true")
    const message = await screen.findByText(
      "Keep the name under 60 characters."
    )
    expect(editor).toHaveAttribute(
      "aria-describedby",
      message.closest("[id]")!.id
    )
    expect(
      within(screen.getByRole("grid")).queryByRole("button", {
        name: "x".repeat(61),
      })
    ).toBeNull()

    // Fixed, the mark goes as it is typed; Enter names the line.
    await user.clear(editor)
    await user.type(editor, "Partner Plan")
    expect(editor).not.toHaveAttribute("aria-invalid")
    expect(editor).not.toHaveAttribute("aria-describedby")
    await user.keyboard("{Enter}")

    expect(
      await screen.findByText("Partner Plan joins Net Revenue.")
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole("grid")).getByRole("button", {
        name: "Partner Plan",
      })
    ).toBeInTheDocument()
  })
})

// 2026-11-17, the developer's request ("сделай также и для страницы P&L как
// делали на странице Controls"): every text in Inter at the Dashboard's and
// the primitives' sizes, 12, 14 and 24px.
describe("DataGridView type", () => {
  // Sizes the page does not use: the block's 18 and 20px, the extra-small
  // badge's 9.6px, and anything set by hand in pixels, as the initials were.
  const OFF_SCALE =
    '[class*="font-mono"], [class*="text-base"], [class*="text-lg"], [class*="text-xl"], [class*="text-3xl"], [class*="text-[0.6rem]"], [class*="text-[8px]"], [class*="text-[9px]"]'

  it("sets the statement in Inter at standard sizes", async () => {
    await renderStatement()

    const frame = document.querySelector<HTMLElement>('[data-slot="frame"]')!
    expect(frame.querySelectorAll(OFF_SCALE)).toHaveLength(0)
    // The chart's headline at the Dashboard's figure size, on its 24px line.
    expect(frame.querySelector(".text-2xl\\/6.tracking-tight")).not.toBeNull()
    // Column names as every other grid in Margin draws them: 12px, regular,
    // muted. The quarters above them keep their weight.
    const head = screen.getByRole("grid").querySelector("thead")!
    expect(head.className).toContain("[&>tr:last-child>th]:font-normal")
    expect(head.className).toContain(
      "[&>tr:last-child>th]:text-secondary-foreground/80"
    )
  })

  it("sets the line sheet at standard sizes", async () => {
    const { user } = await renderStatement()

    await user.click(screen.getByRole("button", { name: "Growth Plan" }))
    const sheet = await screen.findByRole("dialog")
    expect(sheet.querySelectorAll(OFF_SCALE)).toHaveLength(0)
    // The sheet's own 14px, as the Dashboard's sheets.
    const title = sheet.querySelector<HTMLElement>("[data-slot=sheet-title]")!
    expect(title.className).not.toMatch(/text-(lg|base)/)
    // The primitive's 12px tabs.
    for (const tab of within(sheet).getAllByRole("tab")) {
      expect(tab.className).not.toMatch(/\btext-sm\b/)
    }
    // The two figures at the Dashboard's 24px.
    const figures = [...sheet.querySelectorAll(".text-2xl\\/7")].map(
      (figure) => figure.textContent
    )
    expect(figures.slice(0, 2)).toEqual(["$595K", "+7.0%"])
    // Owners' initials at the avatar's small size, 12px.
    const avatars = sheet.querySelectorAll<HTMLElement>("[data-slot=avatar]")
    expect(avatars.length).toBeGreaterThan(0)
    for (const avatar of avatars) expect(avatar.dataset.size).toBe("sm")
  })

  it("sets the variance labels and the export count at the menus' 12px", async () => {
    const { user } = await renderStatement()

    await user.click(screen.getByRole("button", { name: /^Variance/ }))
    const popover = await screen.findByRole("dialog")
    expect(within(popover).getByText("Flag Month Cells").className).not.toMatch(
      /text-sm/
    )
    expect(
      within(popover).getByText("Flag Beyond").closest("div")!.className
    ).not.toMatch(/text-sm/)
    await user.keyboard("{Escape}")

    await user.click(screen.getByRole("button", { name: "Export" }))
    const count = (await screen.findByRole("menu")).querySelector<HTMLElement>(
      "[data-slot=dropdown-menu-shortcut]"
    )!
    expect(count).toHaveTextContent("20 lines")
    expect(count.className).toContain("text-xs")
    expect(count.className).not.toContain("text-[0.625rem]")
  })

  it("brings no off-scale size back in any source file", () => {
    const dir = "features/pnl/components"
    for (const file of readdirSync(dir).filter(
      (name) => name.endsWith(".tsx") && !name.endsWith(".test.tsx")
    )) {
      const source = readFileSync(`${dir}/${file}`, "utf8")
      expect(source, file).not.toMatch(
        /(?<!-)\bfont-mono\b|\btext-(base|lg|xl|3xl)\b|text-\[[\d.]+(px|rem)\]|<Badge\b[^>]*\bsize="(xs|sm)"/
      )
    }
  })
})

describe("DataGridView first paint", () => {
  // The server cannot measure, so its HTML carries the mark PREFILL's CSS
  // keys on; the mounted grid has measured and drops it.
  it("marks the grid on the server and not once mounted", async () => {
    expect(renderToString(<DataGridView />)).toContain('data-prefill=""')

    await renderStatement()

    expect(document.querySelector("[data-prefill]")).toBeNull()
  })

  // The pinned totals wait for the legend to arrive, so the panel that holds
  // them back must be the legend's own parent, and the legend must be named.
  it("holds the totals for a legend that is the panel's own child", () => {
    const page = document.createElement("div")
    page.innerHTML = renderToString(<DataGridView />)

    const legend = page.querySelector("[data-slot=grid-legend]")
    const panel = legend?.parentElement
    expect(legend).not.toBeNull()
    expect(panel?.className).toContain(
      "[&:not(:has(>[data-slot=grid-legend]))_[data-prefill]_tfoot]:invisible"
    )
    expect(panel?.querySelector("[data-prefill] tfoot")).not.toBeNull()
  })
})

// 2026-11-16: the header's notification feed names Paid Search; following it
// opens the line's view here (components/app-shell/open-requests.ts).
describe("DataGridView: a line a notification names", () => {
  it("opens it when the feed asked before the page was there", async () => {
    requestOpen("pnl-line", "paid-search")
    await renderStatement()
    const sheet = await screen.findByRole("dialog")
    expect(within(sheet).getAllByText("Paid Search").length).toBeGreaterThan(0)
    expect(within(sheet).queryByRole("textbox")).toBeNull()
  })

  it("opens it when the feed asks while the page is open", async () => {
    await renderStatement()
    expect(screen.queryByRole("dialog")).toBeNull()
    act(() => requestOpen("pnl-line", "paid-search"))
    const sheet = await screen.findByRole("dialog")
    expect(within(sheet).getAllByText("Paid Search").length).toBeGreaterThan(0)
  })
})
