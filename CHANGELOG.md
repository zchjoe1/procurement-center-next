# Changelog

All notable changes to this template are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the version
numbers follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Transactions CRUD, 2026-11-16: New entry in the Entries header opens a
  manual journal form in the entry sheet (debit, credit, amount, entity,
  cost center, memo), posted as JE-4130 on, with Undo. A person's journal
  is edited from its sheet or its row menu and goes back to the view; what
  a service posted, and every invoice, payment and access event, stays
  history. Over $25,000 an entry is held for the Controller's sign-off and
  joins the review queue.
- The Transactions page, 2026-11-14: ReUI solution-dev-ops-2 in place of
  the placeholder, as ReUI ships it, at `/ledger/transactions`. Entry
  volume by outcome, blocked attempts to review, and every posted entry
  with saved views, display settings, a sheet per entry (details, changes,
  related, raw) and exports. The figures are Margin's demo day and team,
  one ledger with the Dashboard's and Receivables' invoices and payments;
  the range and Export sit in the app header at every width.
- The Controls page, 2026-11-14: ReUI solution-dev-ops-4 in place of the
  Entities placeholder, as ReUI ships it, at `/ledger/controls`. What
  reaches the ledger is judged by payee lists, twelve ordered rules and
  managed safeguards: an hourly activity grid of allowed, held and blocked
  actions;
  Anomaly Screening, Session Trust, an Amount Limit, Minimum TLS and
  Lockdown; rules to drag into order, edit in a condition builder with a
  preview of what they meet, duplicate, turn off and delete with Undo; a
  live decision log with a sheet per action and its trace; blocked, trusted
  and managed payee lists (2026-11-15, where the block lists IP ranges: a
  blocked payee is refused wherever the payment comes from, a trusted one
  skips the later checks, and sanctions lists, reported accounts and high
  risk countries are managed); Test Action, which runs one action through
  every check;
  and JSON and CSV exports. The figures are Margin's: Transactions' demo
  day and team, the Budgets page's vendors as payees, the entities US Inc,
  UK Ltd and DE GmbH, payment releases
  over $25,000 held for sign-off, and refusals the smallest share of what
  the controls act on. Test Action and New Rule sit in the app header at
  every width, as their icons on a phone (2026-11-15); the page fills the
  width of the window and its frames are dense, as the other pages' are
  (2026-11-15). New packages: the four `@dnd-kit` ones the rules' drag
  handle imports.
- Controls CRUD, 2026-11-16: a rule can be viewed (View, first in its row
  menu: the rule read in the block's sheet, with Edit Rule under it), and
  a payee list entry can be viewed (its name, or View in its menu) and
  edited (Edit in its menu, or Edit Entry under the view: list, note and
  expiry). A form opened from a view saves back to it; every save has
  Undo. Adding, the rule's form, deleting and removing are the block's
  own.
- Account settings, 2026-11-14: ReUI Dialog 10 behind the account menu, as
  ReUI ships it. Settings and Help & Support gave way to Profile, Workspace,
  Team, Billing and Preferences; each opens the dialog on its own tab, and
  the rail switches between them. Profile is the signed-in account (Mira
  Stone, the sidebar's photo), the workspace is ReUI on `reui.margin.app`,
  and the role and landing-view lists are Margin's.
- The account menu, 2026-11-14: its items sit in two labelled groups,
  Account (Profile, Preferences) and Workspace (Workspace, Team, Billing);
  the header reads Head of Finance · ReUI rather than the email the trigger
  already shows; Billing carries the Business plan; and Help & Support is
  back, a mail link to support@reui.io.
- The Receivables page, 2026-11-13: ReUI data-grid-advanced-28 in place of
  the placeholder, as ReUI ships it. Invoices grouped by next step under
  three cards (what needs you, what waits, what lands in 30 days), status
  chips, a timeline per invoice, expected pay days with confidence, multi-
  currency balances, a customer sheet with payments, reminders and notes,
  record payment, log a call, settle a dispute, send, resend, void, write
  off, hand to collections, bulk actions with Undo, and CSV export. The
  figures are Margin's and one ledger with the Dashboard's: every invoice of
  its queue under the same number, buyer and amount, one numbering, and the
  KPI row's $36K past due; one invoice past 30 days.
- Receivables CRUD, 2026-11-13: New Invoice in the frame's header opens the
  block's form blank, saved as a draft or sent at once as INV-8141, with
  Undo; viewing, editing and removing are the block's own.
- The Cash Flow page, 2026-11-13: ReUI chart-21 in place of the
  placeholder, as ReUI ships it. Operating cash by month or quarter: closing
  cash, net cash flow, gross burn with months of cover and the low point
  against the reserve; a Flows plot of cash in, out and net under the
  balance over a $2.2M reserve floor, or a Waterfall from the opening; where
  the cash came from and went; ranges of 6 months, year to date and 12
  months; layers to hide; CSV and copy exports; Reset View with Undo. The
  figures are the Dashboard's: the months run to October 2026, the last
  closed month; cash in from customers is the KPI row's net revenue, split
  by plan as the revenue chart splits it; cash out is its burn; and its
  Cash Runway tile reads the same cash every month, so its tooltips and
  this page agree from November 2025 on. Revenue runs close to burn, so
  the year nets +$5K and the winter months dip below zero.
  Months of cover is read at the latest month's burn, as the tile reads
  runway, so October is 18.3 on both. Runway on the Dashboard holds near 18
  months and reads +0.1 mo against October, where it read +1.1. The chart
  fills the screen, width and height, where the block stops at 1024px wide;
  the plot takes the extra height, and a laptop screen too short for it
  scrolls as before. Under the chart, ReUI data-grid-expansion-2 lists the
  same months line by line: Cash, Operating Flow, Income, Expenses and
  Treasury opening into their items, against a plan in Actuals, Plan and
  Variance, with search, a section filter, a month-range calendar and
  Expand All. Every actual is the chart's, income is planned at the KPI
  row's revenue plan; one spend line runs over plan and one income line
  short. The chart's frame is dense, as the grid's, and its toolbar
  controls are 28px, as every other toolbar's. Line items open in a sheet
  from their name: the year and every month, actual against plan. Lines
  under Income, Expenses and Treasury edit there (name and monthly plan),
  New Line adds one, and both toasts have Undo; actuals are booked and
  stay. Every line item has Edit in its row, Cash's and Operating Flow's
  too: a plan set on one of those is shared across the lines it comes
  from. The grid's left and right edges line up with the chart's, 16px in.
- The Scenarios page, 2026-11-12: ReUI data-grid-advanced-7 in place of the
  placeholder. The pro forma of a what-if against the plan, buying a
  partner's customer book, on the ReUI DataGrid: growth rates, revenue,
  expense, EBITDA, cash flow and return sections with subtotals, a pinned
  Total ROI, a deal toolbar that reprices the loan, a 5 to 20 year horizon,
  a focused year, rows that scroll with no bar and fade at the header and
  the totals, a frame that fills the window's height from md so the totals
  stay on screen, inputs edited in place or pasted, and lines added, edited,
  duplicated, reset and removed with Undo. The block is as ReUI ships it but
  for the grid's scrolling; the content is Margin's. Three scenario cards
  (ReUI stats-17) sat over the grid the same day and were removed, with
  their add, edit and delete, before any release.
- The Budgets page, 2026-11-12: ReUI data-grid-advanced-27 in place of the
  placeholder. A project budget on the ReUI DataGrid: four health tiles
  (total budget with the reserve, actual spend, forecast, at risk), lines
  under their workstreams or vendors on a schedule with slips, spent chips,
  forecasts edited in place, Over/Under with what drives it, views for over,
  under and late lines, search, a line sheet with spend, decisions (cover,
  release, adjust, hold) and the change log, add, edit and delete with Undo,
  and CSV export. The budget is Margin's Billing replatform on the demo's
  Nov 04, 2026; the plan, rates and reserve are the block's, and the spend
  and forecasts put three of its 22 lines over budget with the project
  forecast $840 under. Its in-house lines belong to
  Margin's finance team (Priya Shah, Anika Rao, James Whitaker), and Mira
  Stone makes every write. The tiles go four across by the frame's width,
  not the window's, so the sidebar does not squeeze them. After a line is
  deleted the keyboard focus goes to Add Line, where the block left it on
  the page's top. Every control in the grid's toolbar is as tall as its
  search, 28px. From md the budget fits the height the shell leaves and its
  rows scroll inside, as the P&L does.
- The P&L page, 2026-11-12: ReUI data-grid-advanced-15 in place of the
  placeholder. A twelve month statement on the ReUI DataGrid: a chart band
  whose bars sit over their month columns, section and margin rows with
  variance against budget or prior year, flags beyond a tolerance,
  confidence sparklines, editable forecast months, search, filters, a line
  sheet with notes, and CSV and copy exports. It fills the shell's height
  from md and scrolls inside. The statement is Margin's: the Dashboard's
  five plans as revenue lines, with each month's net revenue, plan and
  gross margin the KPI row's, to the thousand.
- View Line and New Line on the Scenarios page, 2026-11-12: View Line in a
  row's menu opens the line sheet as a read (section, basis, amount, then
  every year with its share of the section's total), with Edit Line and
  Remove Line under it; an edit from there returns to the view. New Line, a
  primary button in the grid's header, opens the line form with a section
  to pick. A line added from the sheet is scrolled into view, with Undo.
- New Line on the P&L page, 2026-11-12: a primary button in the statement's
  header opens the line sheet as a form (name, section, owner, the three
  open months, confidence). The saved line joins its section, scrolled into
  view and focused, with Undo. A line is still viewed from its name, edited
  from its sheet or row menu, removed after a confirm, and added in place
  from a section's own button, as the block ships them.
- Revenue by Plan on the Dashboard, 2026-11-11: ReUI chart-9 in place of
  dashboard-7's Revenue Pace. Net revenue by month for Margin's five plans,
  the last six months as stacked 3D prisms, the open month hatched up to its
  month-end forecast, four figures above it, a month range, plan and display
  menu, a legend that isolates one plan, refresh, and CSV and copy exports.
- Margin Summary on the Dashboard, 2026-11-11: ReUI solution-travel-2's
  trip summary in place of dashboard-7's Channel Mix. The month's margin
  against its target with revenue, cost and profit, margin by channel, the
  lowest-margin line, the month's invoices paid with a Chase, and Publish,
  held back while an invoice is disputed. Invoices paid and disputes follow
  the invoice queue,
  and a channel or the lowest line shows its invoices there. It sits in a
  19rem rail beside the revenue chart and stacks below it on narrow screens.
- Invoice CRUD on the Dashboard, 2026-11-11: New Invoice beside Exceptions
  opens the invoice sheet as a form (customer, channel, plan, quantity, issue
  date, status, stage, percent collected, with the total read out), and the
  sheet's view gains Edit, which turns it into the same form, and Delete,
  which asks first and offers Undo. Changes last until the page reloads.
  Tests cover the draft rules and the view, add, edit and delete flows.
- Header search and notifications, 2026-11-10: every page's header
  ends with ReUI App Shell 12's search and notifications, as the block ships them
  (`components/app-shell/search-menu.tsx`, `notifications-menu.tsx`). Search
  opens a dialog from its button or Cmd/Ctrl+K; the bell opens a 320px
  popover feed with an unread dot and count, Mark all as read and View All
  Notifications. The feed is Margin's (`notifications-data.ts`): an invoice
  approval, a budget at 92%, the month-end close, a payment, a bank feed.
  Installed with the CLI: `@reui/rating`, `button-group`, `dialog`,
  `progress`, `scroll-area`. The feed scrolls with no visible scrollbar and
  fades only the edges with more past them (`scroll-area-fade-y` in
  `globals.css`, Base UI's own scroll fade). The search dialog is a 48px row,
  the header's height, its icon, field and close button on one centre line,
  with no fill behind the field.
  The Settings button and the separator before it, added after them, were
  removed on 2026-11-11; Settings stays in the account menu. Below `md` the
  breadcrumb shows the page alone, as App
  Shell 12's does, so the row fits a 320px phone without truncating.
- Dashboard, 2026-11-10: `/` is ReUI Dashboard 7 (`@reui/dashboard-7`) as
  the block ships it, relocated to `features/dashboard/`: four KPI tiles
  (ReUI Room Board's KPI row, `@reui/solution-bookings-4`, in place of the
  block's panels, each with its move, a chart of the months around it and
  two facts), a stacked revenue chart against a dashed plan line, a
  channel mix bar chart, a searchable, sortable, paginated invoice queue and
  an invoice sheet. Only content changed, to Margin's month on Nov 04, 2026;
  the block's page wrapper, minimum height and maximum width were removed for
  the shell. The invoice sheet floats 16px in from the screen's edges, as
  Strata's sheets do. Every Frame on the page is dense, the KPI tiles', the
  charts', the queue's and the sheet's sections alike. Margin's surface
  mode is Frame from here on. A sonner Toaster is
  mounted in the root layout for the Export toast. Tests cover the data rule
  and the queue's search and Exceptions filter.
- Sign-in page, 2026-11-10: `/sign-in`, outside the shell, is ReUI Auth 19
  (`@reui/auth-19`) as the block ships it, relocated to `features/auth/`. Only
  content changed: the card's description, and the email starts filled with
  the shell's account, mira@reui.io. Continue with email sends the demo magic
  link: that address lands on the Dashboard, any other is refused under the
  field. The account menu's Sign Out now asks first, in Strata's "Sign out?"
  dialog, and loads `/sign-in`. Tests cover the service, the form and the
  dialog.
- Header logo on phones, 2026-11-10: below `md` the header starts with the
  logo, a link home, before the sidebar trigger. Tablets and desktop keep the
  logo in the sidebar only.
- Page-load bar, 2026-11-10: a 2px `bg-primary` line pinned to the top of
  the viewport that starts the moment a navigation begins and finishes once
  the new route has rendered. Strata's tuned implementation, ported:
  `components/top-progress-bar.tsx`, mounted once in `app/layout.tsx`. Links,
  back and forward, and `router.push`/`replace` (through the new
  `instrumentation-client.ts`) all start it. Two test files cover the click
  filter and, on a fake clock, the ramp, the 400ms minimum, the two-phase
  finish, the 12s safety timeout, reduced motion and cleanup.
- App shell, 2026-11-09: Margin's shell, from `@reui/app-shell-17`, mounted
  once in `app/(app)/layout.tsx`. A floating sidebar that collapses to an icon
  rail (Cmd/Ctrl+B) and becomes a drawer on phones, a header with the section
  and page as a breadcrumb, and the routed page in a floating inset. Four nav
  groups: Home (Dashboard), Plan (P&L, Budgets, Scenarios), Cash (Cash Flow,
  Receivables) and Ledger (Transactions, Entities), each page at its
  own route with an empty state for now, and `/plan`, `/cash` and `/ledger`
  redirecting to their first page. The block's chat parts are removed;
  `docs/DECISIONS.md` has what was kept and what was adapted.
- Tests, 2026-11-09: `components/app-shell/data.test.ts` holds the nav to its
  routes: the four groups in order, a `page.tsx` for every href, the section
  redirects, and the active-item and breadcrumb matching.

### Changed

- Notifications, 2026-11-16: the bell's feed works. Opening a notification
  reads it and goes to its page, opening the record it names (an entry on
  Transactions, an invoice on Receivables, a line on the P&L); Approve,
  Join, Accept and Decline settle it in place with Undo; Mark all as read
  has Undo; a shared file downloads; View All opens the whole feed by day
  with an Unread tab. Its records are Margin's: Marco's role grant waiting
  for a second approver, Summit Outdoor's INV-8140, Paid Search, the
  Billing replatform budget and Cash Flow's own export.
- Form validation, 2026-11-16: every form on every page is checked in the
  browser before it saves, the way shadcn documents it (React Hook Form and
  Zod): a refused field is marked, says what to do under it, and takes
  focus. Forms that checked nothing now do (account settings, the payee
  lists' add form, the popovers' notes and days, sign-in), and figures past
  a bound are refused with a message instead of clamped. Inline grid and
  toolbar editors say why in a tooltip. New packages: `react-hook-form`,
  `zod` and `@hookform/resolvers`.
- Tests, 2026-11-16: a test may take 20 seconds, not Vitest's default 5.
  The page tests take 2 to 5 seconds each once all forty files run side by
  side, and three ran out of time on a busy machine. Nothing is retried.
- Controls' button sizes, 2026-11-16: the buttons in the rule, entry and
  action sheets, the Activity chart's All and Flagged toggle and the add
  entry form's two buttons are 28px, the size of the page's other buttons
  and of the forms' fields; they were 24px, the toggle with 10px text.
- Unused code, 2026-11-17: Cash Flow's two line validators, unused by the
  form since it moved to its schema, are gone (their test reads the same
  rules); a test that waited outside `act` now waits inside it. Nothing
  else unused; the console is clean.
- Sixth stability audit, 2026-11-17: on a slow device five groups no longer
  step as they arrive (the Dashboard's queue tools, the P&L chart's
  readout, Receivables' Export and New Invoice, Transactions' outcome
  chips, Cash Flow's range buttons), Budgets' tile bars keep their width,
  and the Dashboard's invoice sheet no longer redraws the queue under it.
  Nothing moves at rest.
- Sheets and shell type, 2026-11-17: the notification feed and its sheet
  are 12px throughout (times, pills, the amount and the buttons were 10 and
  11px; the buttons are now 24px tall); account settings' title is 14px
  and its descriptions, pickers and badges 12px; sign-in's wordmark 14px
  and its header question 12px; Budgets' forecast range toggle 12px on
  28px; the amount in Receivables' invoice form and Transactions' entry
  form 12px from md, as its inputs. Every sheet and dialog on every page
  was checked.
- Sign-in wordmark weight, 2026-11-17: "ReUI" beside the sign-in logo is
  semibold, as the sidebar's (Inter 14px/20px, 600); Auth 19 set it medium.
  Its line stays 20px, so nothing moves.
- Controls' type, 2026-11-17: every text on the page, its sheets, the
  Test Action dialog and the code blocks is Inter, where IDs, IPs,
  conditions, requests and code were monospace. Column names are 12px
  regular as on the other grids, tabs and sheet titles at their
  primitives' sizes, the Decision Log's Matched By 12px as its row, and
  the 13, 10 and 9px texts 12px. No row or frame changed height.
- Transactions' type, 2026-11-17: as on Controls, every text on the page,
  its entry sheet, the entry form, the filters and the code blocks is
  Inter, where times, actions, IDs, IPs, cost centers and code were
  monospace. The sheet's title is the sheet's own 14px, not 16, and an
  ID among a sheet's facts takes its row's 14px. No grid row, frame or
  code block changed height.
- Cash Flow's type, 2026-11-17: as on Controls, every text on the page,
  its line sheet and the grid's tooltips is Inter at the primitives'
  sizes. The stat strip's four figures are 24px, the Dashboard's (Closing
  Cash was 30px, the others 20); the grid's tabs 12px, the line sheet's
  titles 14px, its months' column names 12px regular as on every grid,
  and the tooltips' 11 and 10px texts 12px. The stat row is 4px shorter;
  no grid row or other frame changed height.
- Receivables' type, 2026-11-17: as on Controls, every text on the page,
  its invoice sheet, the invoice form, the popovers and the dialog is Inter
  at the primitives' sizes. A balance in the grid is 14px medium, as the
  Dashboard's amounts, not 16px semibold; the cards' three figures are the
  Dashboard's 24px KPI figure, not 20; the open-invoice badges 12px, not
  10, with the Customer column 6px wider so no contact is cut; the sheet's
  and the form's titles 14px, not 16 and 18; a person in the Owner select
  12px, as the field's other values; the payment chart's label 12px, not
  11. No grid row changed height; the cards are 3px taller.
- Budgets' type, 2026-11-17: as on Controls, every text on the page, its
  line sheet, the line form, the forecast popover and the dialog is Inter at
  12 and 14px with 24px figures. The health tiles' figures are the
  Dashboard's 24px, not 16, so a tile is 6px taller and the four go across
  from a 1072px frame, not 1034, where the figures clear the sparklines;
  the sheet's title 14px, not 18; the Activity tallies and the Decision
  pace 24px, not 18, the tallies stacked on a phone; the Line and Basis
  column names 12px regular as every other grid's; the number fields' 12px
  from md, as the form's other fields. No grid row changed height.
- Scenarios' type, 2026-11-17: as on Controls, every text on the pro forma,
  its line sheet, the line forms, the menus and the dialog is Inter at 12
  and 14px. The line sheet's title is 14px, not 18; the note beside Total
  ROI 12px, not 13; the column names 12px regular in the muted tone of
  every other grid's, not medium in the foreground. The sheet's header is
  4px shorter; no grid row, column or frame changed size.
- P&L's type, 2026-11-17: as on Controls, every text on the statement, its
  line sheet, the line forms, the menus, the popovers and the dialog is
  Inter at 12 and 14px with 24px figures. The chart's headline is 24px,
  not 20; the sheet's two figures 24px, not 18, two across on a phone; the
  sheet's and the forms' titles 14px, not 18; the sheet's tabs 12px, not
  14; the column names 12px regular in the muted tone of every other
  grid's, not semibold in the foreground; the notes count, owners'
  initials, the Variance labels and the export count 12px, not 9.6, 8 and
  9, 14 and 10. No grid row, column, frame or popover changed size.
- Dashboard's type, 2026-11-17: as on Controls, every text on the page, the
  invoice sheet, the invoice form, the menus and the tooltips is Inter at
  12 and 14px with 24px figures. The SKUs are Inter, not monospace, and in
  the invoice sheet at their row's 14px; Revenue by Plan's plan key and
  Total label are 12px on 28px chips, not 10px on 24px, so the chart row is
  4px taller on a desktop and 12px where the key wraps.
- Budgets' row tiles, 2026-11-17: the glyph beside each workstream, vendor
  and line, in the grid and the line sheet, is the Dashboard's raised icon
  tile, where it was a plain outlined one. Rows keep their height.
- Breadcrumb type, 2026-11-17: the header's breadcrumb is 13px, the
  sidebar's size, as the other ReUI templates set theirs; it was 12px. Its
  line and place in the header are unchanged.
- Account menu type, 2026-11-17: the sidebar's account menu is set at the
  sidebar's sizes, as the other ReUI templates set theirs: its items, group
  labels, the line under the name and the Business badge are 13px, the
  name 14px. They were 12px, with the badge at 10px. Rows stay 28px.
- Controls' icon tiles, 2026-11-17: every tile on the page is the
  Dashboard's raised one, as in its KPI row; the payee lists' entries keep
  their red or green glyph.
- Controls' icon tiles, 2026-11-16: the Safeguards' and the managed
  lists' tiles are the tinted ones the other pages use, where the block
  draws plain outlined squares. Dev Malik and Tomas Lind wear their
  portraits there, as on Transactions.
- Controls on the Dashboard's figures, 2026-11-16: its sums are Margin's
  month, $131,000 going out with $2,410,000 on hand. The amount limit is
  $50,000 (was $250,000); the trusted list lets out a $26,000 payroll
  funding, the $7,800 rent and the $11,480 contractor run, the sums Cash
  Flow and Transactions give them; a Stripe check carries the $6,080
  payout; a vendor bill is $120 to $2,400. Hold large releases counts 4
  hits a day (was 486), and what is held is mostly an unrecognised
  session. The half hour the log opens on lets out $39,831, where it let
  out $1.3M.
- Navigation, 2026-11-14: Ledger's second page is Controls, at
  `/ledger/controls`; Entities and `/ledger/entities` are gone. The entities
  stay a filter on Transactions and a condition in Controls' rules.
- Sidebar text, 2026-11-12: nav items, group labels and the account's email
  are 13px, up from base-mira's 12px, on the same 16px line, so no row
  changes height: nav rows 32px, the account row 48px. One rule in
  `globals.css` sets it for the desktop sidebar and the phone drawer.
- Dashboard figures, 2026-11-11: November's sixteen invoices now add up to
  the month's net revenue, $128,420 (quantities changed; the same five open
  the queue). The margin summary's lines and the revenue chart's November
  are those invoices by channel and plan.
- Dashboard header, 2026-11-11: the row above the KPI tiles is removed, its
  title, date, sync line and date range picker; the KPI row opens the page.
  The Invoice Queue and Export read the month to date, Nov 1-4, 2026. The
  page keeps a screen-reader-only h1 and status line.
- Export, 2026-11-11: the Dashboard's Export is a ghost button in the app header, before
  search and notifications, through an `@actions` parallel route any page can
  fill; the page header keeps the date range. It still saves the invoice
  queue's current view and is disabled while that view is empty. Only the
  Dashboard shows it, after client navigation too.
- Account menu, 2026-11-11: the sidebar footer's account row ends with App
  Shell 7's up-down chevron, with its classes (16px, half opacity, hidden on
  the icon rail), so it reads as a menu.
- Auth buttons, 2026-11-10: Continue with Google, Continue with GitHub,
  Continue with email and the sign-out dialog's Cancel and Sign out state
  `size="default"`, which they already took implicitly: 28px (`h-7`), so
  nothing moves. The provider buttons keep Auth 19's `px-4` and 16px logos.
  Tests hold all five at `h-7`.
- Sign-out dialog icon, 2026-11-10: drawn as the Dashboard's raised icon
  tile, a background-coloured border (2px, 1px in dark), its shadow and an
  `accent-foreground` glyph on the media's muted fill. It keeps the media's
  32px box and 16px glyph.
- Sign-in page scroll, 2026-11-10: `/sign-in` scrolls in its own box with
  its scrollbar hidden, and fades only the edges with more past them while
  it overflows (shadcn's `scroll-fade-y`, a scroll-driven mask, 32px reveal).
  A page that fits has no fade. A new hook, `hooks/use-scroll-fade-reset.ts`,
  clears the fade Chrome otherwise kept once the page stopped overflowing
  (window made taller, phone turned upright, the email error gone), with a
  test.
- Sidebar nav icons, 2026-11-10: muted, `text-muted-foreground/70`, as App
  Shell 17 draws its Pinned and Recent rows. Text, weight, sizes and spacing
  were already the block's in the Mira style and are unchanged.
- Phone drawer motion, 2026-11-10: with reduced motion the drawer fades
  without its 40px slide. Its backdrop (80%) and motion otherwise stay as the
  shadcn registry ships the sheet for base-mira.
- Sidebar collapse button, 2026-11-10: no `-me-1`; it sits 8px from the
  panel's right edge, in line with the nav items' right edge.
- Header height, 2026-11-10: 48px (`h-12`) in place of 56px, the sidebar
  header's height, so the breadcrumb lines up with the sidebar's logo row.
- Page scroller and glass header, 2026-11-10: every page scrolls in one
  scroller with its scrollbar hidden, the header sticky inside it as frosted
  glass, after ReUI ai-chat-12. A shade under the header appears once the page
  is scrolled under it, and a fade at the bottom shows only while there is
  more below; a page that fits shows neither.
- Icon rail, 2026-11-10: the collapsed sidebar's items are evenly spaced,
  33px apart, instead of 40px between sections and 33px within them. The
  expanded sidebar is unchanged.
- Icon rail separators, 2026-11-10: on the collapsed sidebar a thin, 24px
  `SidebarSeparator` divides Home, Plan, Cash and Ledger, centred under the
  icons and 8px clear of them on each side, and eases in with the collapse. Expanded, the section
  labels divide them as before and the separators take no space.
- Page body, 2026-11-10: `p-4`, 16px on every side at every width, in place
  of `px-4 py-3 lg:py-4`; phones and tablets gain 4px above and below.
- Phone drawer, 2026-11-10: the sidebar below `md` is the desktop's floating
  panel: 255px, 8px from the edges, rounded, with the desktop's background,
  ring and shadow, in place of a 3/4-width grey sheet. A rule in
  `app/globals.css`, since the primitive passes no className to its sheet.
- Sidebar logo, 2026-11-10: centred on the nav icons' axis. Its box is the
  nav buttons' 32px (`size-8`) instead of 28px, so the tile no longer sits 2px
  left of the icons on the collapsed rail.
- Pages, 2026-11-10: `PagePlaceholder` stacks the title and the empty state
  `gap-4` (16px) apart, in place of `gap-6`.
- Sidebar footer, 2026-11-10: no `pb-3`; the primitive's `p-2` on every side,
  so the account button is 8px from the bottom as from the left.
- Header and page body, 2026-11-10: horizontal padding `px-4` at every width,
  in place of `px-3 lg:px-4` on the header and `p-3 lg:p-4` on the body, whose
  vertical padding stays `py-3 lg:py-4`. The breadcrumb and the page title now
  share one left edge.
- Sidebar, 2026-11-10: a collapsed sidebar stays collapsed across reloads.
  `app/(app)/layout.tsx` reads the cookie the sidebar already writes and the
  server renders it in that state, with no flash. Every route in `app/(app)/`
  is now rendered per request rather than prerendered; `sidebar-state.test.ts`
  holds the cookie name to the primitive's.
- Sidebar, 2026-11-10: the nav scrolls with a hidden scrollbar and fades its
  top or bottom edge only while there is more to scroll that way (shadcn's
  `scroll-fade-y`). The collapsed icon rail now scrolls too instead of
  clipping.
- Account, 2026-11-10: the sidebar's account is Mira Stone, mira@reui.io, with
  App Shell 17's photo and green presence dot, in place of "Jordan Lee" with
  initials. The photo loads from images.unsplash.com, the app's one remote
  request. `README.md` says so, and it and `.env.example` no longer claim "no
  network calls".
- Brand, 2026-11-10: the sidebar shows the ReUI mark and the wordmark "ReUI",
  App Shell 17's own, in place of a lucide glyph and "Margin". Page titles
  still read "<Page> · Margin".
- App shell, 2026-11-09: `/` is now the Dashboard inside the shell; the base's
  scaffold page is gone, and the theme toggle it showed lives in the account
  menu. The root layout adds `TooltipProvider` and titles every page
  "<Page> · Margin".

- Design, 2026-11-09: shadcn style Nova to Mira (preset `b1D0dv72`, was `b0`),
  the developer's design settings. Lucide and Inter are unchanged, as are the
  neutral palette, the default radius and the menu. `components.json` now
  says `base-mira`, `components/ui/button.tsx` was reinstalled in the Mira
  style (compact: `h-7` default, `text-xs/relaxed`, `rounded-md`), and
  `lib/utils.ts` re-exports `cn` from the new `cn` dependency. The token layer
  in `app/globals.css` is unchanged; `docs/DECISIONS.md` has why.
- Dependencies, 2026-11-09: every direct dependency to its latest release,
  except TypeScript, still held on 6.x. React and React DOM 19.3.0 to 19.3.1,
  still exact pins; `next` and `eslint-config-next` stay on 16.4.5, already the
  latest. `@base-ui/react` 1.9.0, `lucide-react` 1.70.0, `shadcn` 4.23.0,
  Tailwind CSS and `@tailwindcss/postcss` 4.3.5, ESLint 10.14.0, Prettier
  3.9.10, Vite 8.3.6, `@vitejs/plugin-react` 6.2.1, Vitest and
  `@vitest/coverage-v8` 5.1.0, `@types/node` 26.6.6 and
  `@testing-library/user-event` 14.6.8. The lockfile also moves transitive
  dependencies within their ranges, typescript-eslint to 8.72.1 among them.
  pnpm stays on 12.6.0; `docs/DECISIONS.md` has why.
- Test stack, 2026-11-09: jsdom 30.1.1 to 31.0.0, the one major version in this
  refresh. No config or test change; `docs/DECISIONS.md` has why its breaking
  changes do not reach this base.
- Framework, 2026-11-07: Next.js and eslint-config-next 16.3.6 to 16.4.5, the
  latest stable release, still exact pins. The lockfile moves only `next`,
  `eslint-config-next`, `@next/env`, `@next/eslint-plugin-next` and the
  `@next/swc-*` binaries.
- Framework, 2026-11-07: the block at the top of `AGENTS.md` keeps its text but
  loses its `nextjs-agent-rules` BEGIN/END markers. Since Next.js 16.4,
  `agentRules: false` makes every `next dev` delete whatever sits between those
  markers, so with them in place the block would go on the first dev run. The
  comment in `next.config.ts` says so.
- Toolchain: pnpm 11.18.0 to 12.6.0, pinned in `packageManager`.
  `pnpm-lock.yaml` is regenerated in pnpm 12's two-document format: a short
  first YAML document records the pinned pnpm, then comes the usual lockfile
  body.
- Toolchain: TypeScript stays on 6.x (`^6.0.3`, resolving 6.0.3) rather than
  moving to 7, in all four bases: typescript-eslint 8 does not support
  TypeScript 7, and `astro check` refuses it. `update.ignoreDeps` in
  `pnpm-workspace.yaml` keeps `pnpm up --latest` from undoing the hold; see
  `docs/DECISIONS.md`.
- Toolchain: TypeScript 5.9.3 to 6.0.3 (`^5` to `^6.0.3`). TypeScript 6 defaults
  `types` to empty, so no `@types` package is picked up automatically any more,
  and the comment in `test/globals.d.ts` now says how `@types/node` and
  `@types/react` arrive.
- Toolchain: `@types/node` 20.19.43 to 26.6.3. It types Node 26 APIs while
  `engines.node` still admits 22 and 24; see `docs/DECISIONS.md`.
- Toolchain: every range now names the exact version that was tested, so loose
  major-only ranges such as `^4` are gone.
- Framework: Next.js and eslint-config-next 16.2.6 to 16.3.6, React and React
  DOM 19.2.4 to 19.3.0, all four still exact pins. `@types/react` and
  `@types/react-dom` 19.3.0, `@base-ui/react` 1.8.0, `lucide-react` 1.48.0,
  `shadcn` 4.21.0, `tailwind-merge` 3.7.0.
- Framework: `next.config.ts` sets `agentRules: false`. Otherwise Next.js 16.3's
  `next dev` rewrites the agent-rules block at the top of `AGENTS.md` whenever
  it detects an AI agent; the block stays as written here.
- Test stack: Vitest and `@vitest/coverage-v8` 4.1.10 to 5.0.2, jsdom 30.0.1 to
  30.1.1, `@testing-library/react` 16.3.2 to 16.3.3, `@testing-library/jest-dom`
  7.0.0 to 7.0.1 and `@testing-library/user-event` 14.6.3 to 14.6.7. No config
  change. Under Vitest 5 the Web Storage guard in the test setup installs
  nothing, and its comment now says why it stays.
- Test stack: `@vitejs/plugin-react` 5.2.0 to 6.1.1, with `vite` 8.3.1 added as
  a dev dependency because plugin-react 6 takes it as a peer.
  `@testing-library/dom` 10.4.2 is now declared rather than left to arrive as a
  peer.
- Test stack: the theme toggle test passes
  `scriptProps={{ type: "text/plain" }}` to next-themes' provider, so React 19.3
  no longer logs a console error for its inline script in every run. The app
  keeps the script: rendered on the server, it is what prevents the theme flash.
- Lint: ESLint 9.39.5 to 10.11.0, typescript-eslint 8.66.0 to 8.70.1.
  typescript-eslint 8.71.0 was published on 2026-09-28, the last package of its
  family at 17:13:54 UTC. That was inside pnpm 12's default one-day
  `minimumReleaseAge` on the day of the refresh, so the lockfile resolves
  8.70.1. Its range, in `package.json` or in the dependency that brings it in,
  already admits 8.71.0, so the next `pnpm update` after 17:14 UTC on 2026-09-29
  picks it up, and nothing is held.
- Lint: eslint-plugin-react, which eslint-config-next brings in, crashes on
  ESLint 10, so `eslint.config.mjs` wraps the Next configs in `fixupConfigRules`
  from the new dev dependency `@eslint/compat` 2.1.1. eslint-plugin-react,
  eslint-plugin-import and eslint-plugin-jsx-a11y still declare `eslint <=9` as
  their peer, and `peerDependencyRules` in `pnpm-workspace.yaml` accepts ESLint
  10 for them.
- Formatting: Prettier 3.9.6 to 3.9.9, with no formatting changes.

### Removed

- `PagePlaceholder` and the nav items' empty-state text, 2026-11-14: no
  page is a placeholder any more, and nothing imported them.
- Unused code, 2026-11-16: in the account dialog, a `compact` prop its
  sixteen rows passed and none read, and two options none passed; on
  Controls, two unused icons, an entity's `host`, a managed list's
  `description`, a range's `text` and a status no safeguard set; on
  Transactions, the chart box's `height`. Eight types are no longer
  exported from the files that alone use them. Nothing on screen changes.
- Controls' status badge, 2026-11-15: Enforcing, or Lockdown, beside the
  header's buttons. Lockdown shows on its switch under Safeguards.
- Packages, 2026-11-10: `clsx` and `tailwind-merge`, which nothing imported
  since `cn` replaced them; `LICENSE.md`'s third-party table now names `cn`.
- Exports, 2026-11-10: the `NavGroup` type is no longer exported from
  `components/app-shell/data.ts`, where it is only used.
- Unused code, 2026-11-10: the six data-grid files nothing imports
  (`data-grid-cell-selection`, `-column-filter`, `-column-visibility`,
  `-table-dnd`, `-table-dnd-rows`, `-table-virtual`) and the packages only
  they used, `@dnd-kit/core`, `@dnd-kit/modifiers`, `@dnd-kit/sortable`,
  `@dnd-kit/utilities` and `@tanstack/react-virtual`. The `AuthProvider`,
  `MagicLinkResult`, `RevenuePoint` and `ChannelPoint` types are no longer
  exported from the files that alone use them.
- Unused code, 2026-11-12: six primitive files nothing imports
  (`data-grid-column-filter`, `-table-dnd`, `-table-dnd-rows`,
  `-table-virtual`, `filters/filters-date` and `rating`) and the four
  `@dnd-kit/*` packages only they used. Thirty-three names are no longer
  exported from the feature files that alone use them. Gone with them: the
  unread `TONE_BG` class map, the per-month `monthVariance` and
  `marginPct` figures the P&L computed for every row and nothing read, and
  five options no caller passed (`VarianceGauge`'s `showTicks`, `Swatch`'s
  `shape`, `PersonFace`'s `meta`, the Budgets sheet section's `action`, a
  KPI caption's `ink`). The notification feed no longer carries a rating, a
  "+N" avatar count or an online flag, none of which its data set. Nothing
  on screen changes.
- The Payables page, 2026-11-13: the `/cash/payables` route and its sidebar
  item, a placeholder that was never built. The Cash section is Cash Flow and
  Receivables.
- Unused code, 2026-11-13: twenty-two names are no longer exported from the
  Cash Flow and Receivables files that alone use them. Gone with them: an
  eye icon Receivables never drew, a month's short label and a detail row's
  `parent` on Cash Flow, none of which had a reader, and two options no
  caller passed (the money field's `disabled`, the day field's `error`).
  Nothing on screen changes.

### Fixed

- Receivables' invoice form, 2026-11-16: "Net 0" terms can be picked.
- Account settings, 2026-11-16: an edit survives a switch to another tab.
- A payee list entry's row on Controls, 2026-11-16: the name and the
  payee's number met with no gap on a wide screen, and the row grew 14px
  when the log was narrowed to it, its filter glyph dropping under the
  name. The row's title is a flex row again; a row keeps one height.
- Jumps on a slow device, 2026-11-16 (fifth stability audit): groups that
  are placed by their own size were drawn in pieces and moved as the rest
  arrived. The Dashboard's Revenue by Plan columns were drawn wide and then
  narrowed (up to 0.04 of layout shift at 8x CPU); they now have a track
  each from the first frame. Cash Flow's chart stretched into height the
  grid under it had not claimed yet and stepped up as it grew (up to
  196px); its row now keeps its own height until the page is whole. The
  tools at the right of a header or toolbar on the Dashboard, P&L, Budgets,
  Scenarios, Cash Flow, Receivables and Transactions, the Dashboard chart's
  plan key, every grid's pager and the sidebar's foot stepped 24 to 296px;
  each now shows once, whole. Nothing changes place at rest.
- Opening a sheet or dialog on Controls or Transactions, 2026-11-16: it no
  longer renders the page under it. A rule opening on Controls rendered
  1,090 components and now renders 87; an entry opening on Transactions
  rendered 725 and now renders 77.
- Controls on a phone, 2026-11-16: touching or pinning an hour on the
  Activity chart no longer steps the plot and the frames under it by 4px.
- App header on a very slow device, 2026-11-14: a page's header actions
  were drawn before search and notifications had arrived, and moved left
  when they did (144px on Controls at 20x CPU). The header's right-hand
  group now shows once, whole.
- CI typecheck, 2026-11-11: `pnpm typecheck` is `next typegen && tsc
--noEmit`. The `(app)` layout types its `@actions` slot with Next's
  generated `LayoutProps`, which a fresh checkout has not generated yet, so
  CI failed with "Cannot find name 'LayoutProps'" while local runs passed on
  an old `.next`.
- Rows per page, 2026-11-11: picking 10, 15 or 20 no longer flashes a
  scrollbar or shifts the page sideways. The closing list followed its
  trigger off the screen as the queue grew and stretched the document for
  its exit animation; with scrollbars that take space the whole page
  narrowed 15px and came back. Inside the app shell the document no longer
  scrolls (`globals.css`); the shell's own scroller is unchanged.
- Sheets and dialogs beside a grid, 2026-11-12: on the P&L, Budgets and
  Scenarios pages a line's sheet, New Line, the remove dialog and the Budgets
  Forecast popover no longer re-render the whole grid when they open or
  close (about 1,000 to 1,500 components each time, now 5 to 50; the Budgets
  sheet 195 with its charts). Their state moved out of the grid's view into
  a new hook, `hooks/use-detached-state.ts`. Nothing on screen changes.
- The invoice sheet on Receivables, 2026-11-13, from a fourth load and
  interaction audit, the first with Cash Flow and Receivables built
  (docs/DECISIONS.md): an invoice opening or closing, another invoice
  picked inside the sheet, New Invoice and the confirm dialog no longer
  re-render the whole grid (530 to 715 components each time on the
  production build, now 6 to 190, the sheet's own). Their state moved into
  `hooks/use-detached-state.ts`, as on the plan pages. Nothing on screen
  changes.
- The sign-in card on a slow device, 2026-11-13, from the same audit: the
  card and the line under it are centred as one block, and a slow device
  paints before the whole block has arrived, so the title moved up as each
  piece landed, 22 to 122px (11 of 20 loads at 8x CPU, 13 of 15 at 20x; at
  4x once, with the machine busy). The header's "Need workspace access?"
  went 81px left the same way when its link landed (4 of 132 loads at 8x
  to 20x).
  Each group now sits those frames out and shows once, in place; the page
  at rest is unchanged.
- Pinned totals on a slow load, 2026-11-12, from a third load and
  interaction audit (docs/DECISIONS.md): the P&L's totals row no longer
  draws 35px low and steps up when a slow device or connection paints the
  grid before the legend under it has arrived (4 of 8 loads at 4x CPU, at
  every window size). The totals now sit that one frame out and appear in
  place; the pro forma's Total ROI has the same guard.
- Plan pages stability, 2026-11-12, from a second load and interaction audit
  of every page, now with P&L, Budgets and Scenarios built
  (docs/DECISIONS.md):
  - The three grids no longer jump on load. Each one's first paint drew its
    fill column at its starting width and the grid widened it after
    hydration, moving every column after it: P&L 551px at 1920 wide (CLS
    0.18) and 1191px at 2560 (CLS 0.28), Scenarios 563px (CLS 0.11), Budgets
    465px (CLS 0.06). On a screen taller than the statement the P&L's totals
    row also dropped 156px to the floor. CSS now draws the grid's geometry
    until its own sizes apply, as the Dashboard's queue has it: CLS 0 at
    every size from 320 to 3440 wide.
  - On a phone the Budgets grid no longer narrows Line from 224px to 160px
    after its first paint, on a load or coming from another page, and none
    of the three grids shows its pinned actions column over the figures for
    the moment before it drops it.
  - Owner and editor photos on the P&L, Budgets and Scenarios pages and in
    the Dashboard's Margin Summary no longer flash initials first: the
    initials wait 600ms for a photo, as the queue's and the account's do.
- Dashboard stability, 2026-11-11, from a load and interaction audit of every
  page (docs/DECISIONS.md):
  - The invoice queue no longer jumps on load. Its first paint drew Customer
    at 224px and the grid widened it after hydration, moving every column
    after it (527px at 1920 wide, CLS 0.03; 1167px at 2560, CLS 0.06). CSS
    now draws the grid's geometry until its own widths apply: CLS 0.
  - The Net Revenue, Gross Margin and Cash Runway sparklines no longer replay
    their 400ms draw on every keystroke in the invoice search, page change or
    sheet: their axis ticks are memoized.
  - The KPI row and the two analytics charts are memoized, so the queue's
    search, pages and sheet no longer re-render six charts. A keystroke in
    the search went from 85 React commits to 26, and from 136ms to 48ms at
    4x CPU throttling.
  - The queue's and the notification feed's avatars wait 600ms before
    showing initials, as the account menu's do, so a photo replaces an empty
    slot instead of flashing initials on each load, page and open.
- Account avatar, 2026-11-10: the initials no longer flash before the photo.
  Base UI's `AvatarFallback` renders on the server when it has no `delay`, so
  every desktop and tablet load showed "MS" and then swapped in the photo.
  Both avatars in `nav-user.tsx` now wait 600ms before showing the initials:
  a photo that arrives in time replaces an empty slot, and a slow or failed
  one still falls back to the initials. `components/app-shell/nav-user.test.tsx`
  holds it.

- Icon rail, 2026-11-10: the hidden group labels no longer sit over the nav
  items above them. They were invisible but still caught the pointer, so on
  the collapsed sidebar a click or hover on the last item of a group reached
  the next group's label and did nothing. On the rail a label now shrinks to
  zero height instead of sliding up over its neighbour.

- Toolchain: `engines.node` said `>=22.12.0`, which the dependencies do not
  support: jsdom 30 needs 22.22.2 or newer on the 22 line, ESLint 10 needs
  22.13.0, and the corepack bundled with Node 22.12 cannot fetch a current pnpm.
  It is now `^22.22.3 || ^24.16.0 || >=26.3.0`, one range for all four bases.
- Toolchain: `pnpm install --frozen-lockfile` exited 1 with
  `ERR_PNPM_IGNORED_BUILDS` under the pinned pnpm 11, so CI would have failed at
  its install step on its first run: pnpm 11 and later no longer read
  `pnpm.onlyBuiltDependencies` in `package.json`. The field is gone, and build
  approval now lives in a new `pnpm-workspace.yaml` under `allowBuilds`, for
  unrs-resolver only: sharp 0.35 has no install script.

## [0.0.1] - 2026-08-09

The base template. Setup only: no shell, no pages, nothing to sell on its own.

### Added

- Next.js App Router scaffold on TypeScript and Tailwind v4, via
  `shadcn init -t next -b base -p nova`.
- The ReUI token layer in `app/globals.css`, including the nine extended tokens
  the CLI does not write.
- `@reui` registry wired in `components.json`, keyed on `REUI_LICENSE_KEY`.
- Inter, self-hosted through `next/font/google`.
- Light, dark and system themes via next-themes, with a three-way toggle.
- Root `error.tsx` and `not-found.tsx`.
- Tooling: eslint, prettier, tsc and Vitest with Testing Library, all wired and
  all green, plus a GitHub Actions workflow that gates on every one of them.
