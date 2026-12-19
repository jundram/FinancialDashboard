# Financial Performance Dashboard (n8n + Xero)

[![Tests](https://github.com/jundram/FinancialDashboard/actions/workflows/tests.yml/badge.svg)](https://github.com/jundram/FinancialDashboard/actions/workflows/tests.yml)

**Managers often wait for someone to export reports from the accounting system and join them in a spreadsheet.** This project replaces that with one self-service dashboard. n8n reads Xero, calculates the figures, checks them against Xero's own totals, and shows them to people who sign in with an emailed code.

![Tour of the dashboard with synthetic data](screenshots/demo-tour.gif)

**[Try the live demo](https://jundram.github.io/FinancialDashboard/)**. Nothing to install. It runs in your browser on synthetic data and is not connected to Xero.

> "Demo Finance Company" is fictional and every figure is synthetic. The repository contains no company data or credentials.

## What it does

- **Eight views, choose one or more:** overview, revenue, expenses, profitability, cash flow, receivables, payables and monthly performance.
- **Adapts to each organisation's Xero tracking categories**, whether it has none, one or two. No account codes are configured.
- **Checks itself.** Profit, tracking options, cash, receivables and payables are compared with Xero's own totals, and the results are shown on the page.
- **Fails safely.** If Xero is unavailable, the last complete figures stay on screen with a notice. Missing months are never shown as zero.
- **Is secure by design.** Emailed codes, two roles, hashed secrets, an audit log and read-only access to Xero.

## Engineering highlights

| Problem | Solution |
|---|---|
| Xero allows 60 calls a minute, and one extract needs 43 | Three calls at a time, extracts reused for four hours, and Xero's `Retry-After` respected. The page counts down and loads by itself |
| A wrong number is worse than no number | Incomplete extracts never replace good ones, and five checks compare the figures with Xero's own totals |
| Guessing a 6-digit code by sending many requests at once | Each attempt is claimed in the database first, so simultaneous guesses cannot share one |
| Removing someone's access has to work immediately | The user is looked up on every request, so a changed role or a deactivated user takes effect at once |
| Workflow JSON is hard to review | The workflows are generated from readable source files, and the same code runs in the tests |

It uses n8n 2.x, the Xero Accounting API with OAuth 2.0, JavaScript and Chart.js. 26 unit tests and 17 end-to-end checks run on GitHub for every change.

**Not yet done:** it has not been run against a real Xero organisation. The end-to-end tests use a local stand-in for Xero. See [what is and is not tested](tests/test-cases.md).

## How it works

![System architecture](diagrams/system-architecture.png)

1. A user signs in with a 6-digit emailed code.
2. n8n checks the session and role, then looks for a stored extract less than four hours old.
3. If there is none, n8n reads the reports, accounts, invoices and bills from Xero.
4. The data is grouped by Xero account type, calculated, and compared with Xero's own totals.
5. The dashboard shows the figures. Changing view, period or tracking option is instant.

The live workflow has 62 nodes in nine labelled sections, explained in the [workflow documentation](docs/workflow-documentation.md). This is a full extraction in n8n, using the test stand-in for Xero:

![Workflow execution](screenshots/workflow-execution.png)

## Screenshots

| Choosing views, period and tracking options | Cash flow, receivables and payables |
|---|---|
| ![Category selection](screenshots/category-selection.png) | ![Financial reports](screenshots/financial-reports.png) |

## Run it yourself

- **Demo in n8n, no credentials:** import [`workflow/demo-workflow.json`](workflow/demo-workflow.json), publish it and open `/webhook/finance-dashboard-demo`.
- **Live, with your own Xero organisation:** follow the [deployment guide](docs/technical-architecture.md#deployment). Start with the Xero demo company.
- **Tests:** `npm test`. The end-to-end run is described in the [test cases](tests/test-cases.md#how-to-run).

## Documentation

| Document | Contents |
|---|---|
| [Business overview](docs/business-overview.md) | Problem, views, how to measure value, limitations, future improvements |
| [Technical architecture](docs/technical-architecture.md) | Components, calculations, error handling, deployment, settings |
| [Workflow documentation](docs/workflow-documentation.md) | Every section of the n8n workflow, and the API |
| [Xero integration](docs/xero-integration.md) | OAuth 2.0, scopes, endpoints, rate limits |
| [Security and privacy](docs/security-and-privacy.md) | Controls, stored data, known limitations |
| [Test cases](tests/test-cases.md) | What was tested, and what was not |

Planned but not built: budget vs actual, transaction drill-down, scheduled email reports and several Xero organisations.

## Author

**Undram**. Business process automation with n8n, Xero and JavaScript.

Released under the [MIT licence](LICENSE). Not affiliated with or endorsed by Xero or n8n.
