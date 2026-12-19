import { JOURNAL_SIGN_OFF_REASON } from "./data-constants"
import {
  type ActorId,
  type AuthMethod,
  type Category,
  type ChangeKey,
  type Environment,
  type Outcome,
  type Resource,
  type Source,
} from "./data-types"
import { ALNUM, DIGITS, lower, token } from "./data-utils"

// ── Background entries: 18 templates, index arithmetic only ──

type SummaryContext = { r: Resource; i: number; m: number; ok: boolean }

type Template = {
  action: string
  category: Category
  actors: ActorId[]
  resources: Resource[]
  /** A list cycles; a function reads the entity off the resource. */
  environments: Environment[] | ((resource: Resource) => Environment)
  source: Source
  authMethod: AuthMethod
  outcomes: Outcome[]
  summary: (context: SummaryContext) => string
  reason?: string
  changeKey?: ChangeKey
}

const run = (name: string): Resource => ({
  type: "run",
  name,
  id: "",
})

const RUN_POOL = [
  run("Vendor run"),
  run("Contractor run"),
  run("Refund batch"),
  run("Card settlement"),
  run("Sales tax payment"),
]

const envOfName = (resource: Resource): Environment =>
  resource.name.toLowerCase().startsWith("uk") ? "uk" : "us"
export const TEMPLATES: Template[] = [
  {
    action: "payment_run.create",
    category: "payment",
    actors: ["n8n"],
    resources: RUN_POOL,
    environments: ["uk", "us"],
    source: "api",
    authMethod: "oidc",
    outcomes: ["success", "success", "success", "success", "failed"],
    summary: ({ r, ok }) =>
      ok
        ? `Created ${r.id} for the ${lower(r)} from approved bills.`
        : `Tried to create ${r.id} for the ${lower(r)}.`,
    reason: "Two payees had no verified bank details, so nothing was paid.",
  },
  {
    action: "payout.verify",
    category: "payment",
    actors: ["paypal"],
    resources: RUN_POOL,
    environments: ["us"],
    source: "api",
    authMethod: "oidc",
    outcomes: ["success", "success", "success", "failed"],
    summary: ({ r, m, ok }) =>
      ok
        ? `Recipient check passed for ${m % 2 ? 50 : 25}% of the ${lower(r)}.`
        : `Recipient check failed for the ${lower(r)}; the run paused.`,
    reason:
      "PayPal held two payees for identity checks; the run paused until they clear.",
  },
  {
    action: "payment_run.release",
    category: "payment",
    actors: ["james", "mira"],
    resources: RUN_POOL,
    environments: ["us"],
    source: "web",
    authMethod: "sso_mfa",
    outcomes: ["success"],
    summary: ({ r }) => `Released the ${lower(r)} to the bank.`,
  },
  {
    action: "payment_run.recall",
    category: "payment",
    actors: ["anika", "james"],
    resources: RUN_POOL,
    environments: ["us"],
    source: "mobile",
    authMethod: "sso_device",
    outcomes: ["success"],
    summary: ({ r }) => `Recalled the ${lower(r)} before the bank cut-off.`,
  },
  {
    action: "journal.post",
    category: "journal",
    actors: ["anika", "priya", "james"],
    resources: [
      { type: "gl", name: "6400 Software", id: "gl_6400" },
      { type: "gl", name: "6200 Contractors", id: "gl_6200" },
      { type: "gl", name: "4000 Revenue", id: "gl_4000" },
    ],
    environments: ["us", "uk"],
    source: "import",
    authMethod: "sso_mfa",
    outcomes: ["success", "success", "success", "denied"],
    // The memo its poster wrote, so it reads the same posted or held; the
    // journal itself is attached in buildBackgroundEvents.
    summary: ({ r }) => `Adjusting journal to ${r.name}.`,
    reason: JOURNAL_SIGN_OFF_REASON,
  },
  {
    action: "rule.update",
    category: "journal",
    actors: ["anika", "priya"],
    resources: [
      {
        type: "rule",
        name: "stripe-fee-auto-match",
        id: "rule_stripe_fees",
      },
    ],
    environments: ["de"],
    source: "web",
    authMethod: "sso_mfa",
    outcomes: ["success"],
    summary: () =>
      "Raised the stripe-fee-auto-match tolerance to $0.25 for DE GmbH.",
    changeKey: "ruleTolerance",
  },
  {
    action: "recurring.run",
    category: "journal",
    actors: ["anika", "james"],
    resources: [
      { type: "schedule", name: "Rotate bank-feed tokens", id: "REC-221" },
      { type: "schedule", name: "Monthly rent accrual", id: "REC-214" },
    ],
    environments: ["us"],
    source: "web",
    authMethod: "sso_mfa",
    outcomes: ["success"],
    summary: ({ r }) => `Ran ${r.id} on demand.`,
  },
  {
    action: "recurring.pause",
    category: "journal",
    actors: ["anika"],
    resources: [
      { type: "schedule", name: "Monthly rent accrual", id: "REC-214" },
    ],
    environments: ["us"],
    source: "web",
    authMethod: "sso_mfa",
    outcomes: ["success"],
    summary: ({ r }) => `Paused ${r.id} while the lease amendment is booked.`,
  },
  {
    action: "credential.rotate",
    category: "banking",
    actors: ["n8n"],
    resources: [
      {
        type: "credential",
        name: "ops-4821-feed-token",
        id: "cred_ops_4821_feed",
      },
      {
        type: "credential",
        name: "payroll-sftp-key",
        id: "cred_payroll_sftp",
      },
      {
        type: "credential",
        name: "stripe-restricted-key",
        id: "cred_stripe_rk",
      },
    ],
    environments: ["us"],
    source: "api",
    authMethod: "service_key",
    outcomes: ["success"],
    summary: ({ r }) => `Rotated ${r.name} on its rotation schedule.`,
  },
  {
    action: "account_number.reveal",
    category: "banking",
    actors: ["james", "dev", "marco"],
    resources: [
      {
        type: "credential",
        name: "payroll-7730-number",
        id: "cred_payroll_7730_num",
      },
      {
        type: "credential",
        name: "ops-4821-number",
        id: "cred_ops_4821_num",
      },
    ],
    environments: ["us"],
    source: "mobile",
    authMethod: "sso_device",
    outcomes: ["success", "denied", "success"],
    summary: ({ r, ok }) =>
      ok
        ? `Revealed ${r.name} under an approved access request.`
        : `Tried to reveal ${r.name}.`,
    reason:
      "Revealing full bank account numbers needs an approved access request.",
  },
  {
    action: "credential.update",
    category: "banking",
    actors: ["james"],
    resources: [
      {
        type: "credential",
        name: "uk-bacs-file-key",
        id: "cred_uk_bacs",
      },
    ],
    environments: ["uk"],
    source: "web",
    authMethod: "sso_mfa",
    outcomes: ["success"],
    summary: ({ r }) => `Updated ${r.name} from the UK bank portal.`,
  },
  {
    action: "role.grant",
    category: "access",
    actors: ["james", "mira"],
    // Ordered so every blocked grant lands on us-payment-releaser, as its
    // reason says.
    resources: [
      {
        type: "role",
        name: "us-payment-releaser",
        id: "role_us_releaser",
      },
      { type: "role", name: "us-auditor-read-only", id: "role_us_auditor" },
      { type: "role", name: "uk-bill-approver", id: "role_uk_approver" },
    ],
    environments: envOfName,
    source: "web",
    authMethod: "sso_mfa",
    outcomes: ["success", "success", "denied"],
    summary: ({ r, ok }) =>
      ok
        ? `Granted ${r.name} to a cover approver for 8 hours.`
        : `Tried to grant ${r.name} to a cover approver.`,
    reason:
      "Grants of us-payment-releaser need a second approver from Finance.",
  },
  {
    action: "role.revoke",
    category: "access",
    actors: ["mira"],
    resources: [
      { type: "role", name: "us-auditor-read-only", id: "role_us_auditor" },
      { type: "role", name: "uk-bill-approver", id: "role_uk_approver" },
    ],
    environments: envOfName,
    source: "web",
    authMethod: "sso_mfa",
    outcomes: ["success"],
    summary: ({ r }) => `Revoked ${r.name} after the quarterly access review.`,
  },
  {
    action: "card.issue",
    category: "access",
    actors: ["marco", "dev"],
    resources: [
      {
        type: "card",
        name: "saas-virtual-card",
        id: "card_saas_virtual",
      },
    ],
    environments: ["de"],
    source: "web",
    authMethod: "sso_mfa",
    outcomes: ["success"],
    summary: ({ i }) =>
      `Issued saas-virtual-card ending ${token(i + 400, 4, DIGITS)} with a €2,500 monthly limit.`,
  },
  {
    action: "card.freeze",
    category: "access",
    actors: ["mira"],
    resources: [
      {
        type: "card",
        name: "legacy-travel-card",
        id: "card_legacy_travel",
      },
    ],
    environments: ["us"],
    source: "web",
    authMethod: "sso_mfa",
    outcomes: ["success"],
    summary: () => "Froze legacy-travel-card, unused for 90 days.",
  },
  {
    action: "payout.reconcile",
    category: "payment",
    actors: ["stripe"],
    resources: [
      { type: "account", name: "Operating 4821", id: "acct_us_ops_4821" },
      {
        type: "account",
        name: "UK Operating 1180",
        id: "acct_uk_ops_1180",
      },
    ],
    environments: envOfName,
    source: "stripe",
    authMethod: "service_key",
    outcomes: ["success", "success", "success", "success", "failed"],
    summary: ({ r, i, ok }) =>
      ok
        ? `Matched payout po_${token(i + 900, 5, ALNUM)} to ${r.name}; every charge reconciled.`
        : `Payout po_${token(i + 900, 5, ALNUM)} did not match ${r.name}.`,
    reason: "The payout differed from the bank line by $42.18; it stays open.",
  },
  {
    action: "balance.sweep",
    category: "payment",
    actors: ["anika"],
    resources: [
      {
        type: "account",
        name: "UK Operating 1180",
        id: "acct_uk_ops_1180",
      },
    ],
    environments: ["uk"],
    source: "mobile",
    authMethod: "sso_device",
    outcomes: ["success"],
    summary: ({ i, m }) =>
      `Swept the UK operating balance to a £${12 + ((i + m) % 5)},000 payroll buffer.`,
  },
  {
    action: "close.checklist.run",
    category: "journal",
    actors: ["james"],
    resources: [
      { type: "period", name: "UK books, Oct 2026", id: "per_uk_2026_10" },
      { type: "period", name: "UK books, Sep 2026", id: "per_uk_2026_09" },
    ],
    environments: ["uk"],
    source: "web",
    authMethod: "sso_mfa",
    outcomes: ["success", "failed"],
    summary: ({ r, ok }) =>
      ok
        ? `Ran the close checklist on ${r.name}; all 41 checks passed.`
        : `The close checklist on ${r.name} did not finish.`,
    reason:
      "The checklist timed out waiting for the bank feed to catch up to the 31st.",
  },
]
