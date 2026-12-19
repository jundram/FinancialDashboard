# Financial Performance Dashboard (n8n + Xero)

An automated financial performance reporting solution built with n8n and Xero, enabling businesses to retrieve, process and visualise financial information through a configurable dashboard.

![Dashboard with synthetic data](screenshots/dashboard-overview.png)

> **Portfolio demonstration.** This is a generic, independently sanitised implementation. "Demo Finance Company" is fictional and every figure is synthetic. The repository contains no company data, credentials or production exports.

**Try it in ten seconds:** download the repository and open [`demo/index.html`](demo/index.html) in a browser. No installation is needed (an internet connection is, for the chart library).

## Key features

- **Eight views, choose one or more:** Financial Overview, Revenue Performance, Expense Analysis, Profitability, Cash Flow, Accounts Receivable, Accounts Payable and Monthly Performance.
- **Adapts to each organisation's Xero tracking.** With no tracking category the filter is hidden, with one its options appear, and with two a switch appears. Nothing is hard-coded.
- **Accrual or cash basis**, four period choices, and comparison with the same months last year.
- **Figures that check themselves.** Calculated profit is compared with Xero's own profit for each of 24 months, and the result is shown on the page.
- **Safe failure.** If Xero is unavailable, the last complete figures stay on screen with a notice. Missing months are never shown as zero.
- **Secure by design.** Emailed sign-in codes, two roles, hashed secrets, an audit log and read-only access to Xero.
- **CSV export and print.** AI commentary is optional and switched off by default.

## Technology

| Part | Used for |
|---|---|
| n8n 2.x | Webhooks, orchestration, sign-in, storage |
| Xero Accounting API, OAuth 2.0 | The only financial data source |
| JavaScript (n8n Code nodes) | Transformation and calculations |
| HTML, CSS, Chart.js 4 | Dashboard |
| Node.js test runner | 18 unit tests and 11 end-to-end checks |

## Architecture

![System architecture](diagrams/system-architecture.png)

## n8n workflow

![n8n workflow architecture](diagrams/n8n-workflow-overview.png)

The live workflow has 58 nodes in nine labelled sections. Their purpose is explained in [workflow documentation](docs/workflow-documentation.md), and the user journey in the [business process diagram](diagrams/business-process-flow.png).

## Screenshots

| Choosing views, period and tracking options | Financial reports |
|---|---|
| ![Category selection](screenshots/category-selection.png) | ![Financial reports](screenshots/financial-reports.png) |

A full extraction in n8n, run against the local Xero stand-in used by the tests:

![Workflow execution](screenshots/workflow-execution.png)

## How it works

1. A user opens the dashboard and signs in with a 6-digit emailed code.
2. n8n checks the session and role, then looks for a stored extract less than four hours old.
3. If there is none, n8n reads the reports, accounts, invoices and bills from Xero.
4. The data is classified by Xero account type, calculated, and compared with Xero's own profit.
5. The dashboard shows the figures. Changing view, period or tracking option is instant; changing basis or tracking category asks n8n for another extract.

## Xero integration

The workflow makes 43 read-only calls for a typical extract, at most three at a time, which stays inside Xero's limit of 60 calls a minute. Tokens are stored and refreshed by n8n's encrypted credentials. Scopes, endpoints, limits and error handling are in [Xero integration](docs/xero-integration.md).

## Installation

**Demo, no credentials needed**

1. In n8n, import [`workflow/demo-workflow.json`](workflow/demo-workflow.json) and publish it.
2. Open `https://YOUR-N8N-ADDRESS/webhook/finance-dashboard-demo`.

**Live, with your own Xero organisation**

1. Import [`workflow/setup-data-tables.json`](workflow/setup-data-tables.json), put your email address in **First manager**, and execute it once.
2. Import [`workflow/financial-performance-dashboard.json`](workflow/financial-performance-dashboard.json).
3. Create the three credentials and edit the **Settings** node (below).
4. Publish it and open `https://YOUR-N8N-ADDRESS/webhook/finance-dashboard`.

Full steps, including running n8n in Docker, are in [technical architecture](docs/technical-architecture.md#deployment).

## Configuration

| Credential in n8n | Type | Contains |
|---|---|---|
| Xero OAuth 2.0 | OAuth2 API | Client ID and secret of your Xero app |
| Dashboard signing secret | Crypto | A long random HMAC secret |
| SMTP account | SMTP | Your mail server |

| Setting | Default | Meaning |
|---|---|---|
| `xeroTenantId` | `YOUR_XERO_TENANT_ID` | The Xero organisation to read |
| `timezone` | `Australia/Sydney` | Decides which month is the last complete one |
| `cacheHours` | `4` | How long an extract is reused |
| `emailFrom` | `no-reply@example.com` | Sender of sign-in codes |
| `aiCommentary` | `false` | Optional commentary, managers only |

## Security

Secrets live only in n8n credentials. Sign-in codes and session tokens are stored as HMAC-SHA256 hashes, and permission is checked on every data request. See [security and privacy](docs/security-and-privacy.md).

## Testing

```
npm test
npm run test:e2e
```

The end-to-end run imports the workflows into an empty n8n and uses local stand-ins for Xero and email. **It has not been run against a real Xero organisation.** Use the [Xero demo company](https://developer.xero.com/documentation/development-accounts/) first. Coverage and manual checks are in [test cases](tests/test-cases.md).

## Business value

The dashboard replaces repeated manual report exports with one self-service view. No savings are claimed here, because none were measured. [Business overview](docs/business-overview.md#measuring-value) lists what to measure before and after adoption.

## Existing, improved and proposed

| Status | What |
|---|---|
| **Carried over from the original concept** | n8n webhooks serving a dashboard, Xero as source, emailed codes, roles, audit log, cached extracts, accrual and cash basis, profit check, revenue, expense, profitability, cash flow, receivables and monthly views |
| **Improved in this version** | Multi-select views, automatic tracking categories, classification by Xero account type, dedicated payables view, signing secret in a credential, credential-free demo, setup workflow, CSV export, synthetic data, automated tests, new design |
| **Proposed, not built** | Budget vs actual, transaction drill-down, scheduled email reports, several Xero organisations |

More detail is in [future improvements](docs/business-overview.md#future-improvements).

## Repository

| Folder | Contents |
|---|---|
| `workflow/` | Three importable n8n workflows (generated, do not edit by hand) |
| `src/` | Source of the Code nodes and dashboard |
| `scripts/` | Build scripts: `npm run build` regenerates workflows, examples, demo and SVG diagrams |
| `docs/`, `diagrams/`, `screenshots/` | Documentation |
| `examples/` | Synthetic Xero-shaped input and the resulting output |
| `tests/` | Unit and end-to-end tests |

## Author

**Undram**. Business process automation with n8n, Xero and JavaScript.

Released under the [MIT licence](LICENSE). Not affiliated with or endorsed by Xero or n8n.
