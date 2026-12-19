# Technical architecture

![System architecture](../diagrams/system-architecture.png)

## Components

| Component | Where | Notes |
|---|---|---|
| Dashboard page | Served by `GET /webhook/finance-dashboard` | Contains no figures. n8n serves it in a browser sandbox, so the session token is kept in memory and is lost on reload |
| Dashboard API | `POST /webhook/finance-dashboard-api` | Actions: `request`, `verify`, `data`, `commentary` |
| Data tables | n8n | `fpd_users`, `fpd_auth`, `fpd_audit` |
| Extract store | Workflow static data | At most four complete extracts, for basis and tracking category combinations |
| Credentials | n8n, encrypted | Xero, signing secret, SMTP |

## Transformation

[`src/nodes/build-dataset.js`](../src/nodes/build-dataset.js) turns raw Xero responses into one compact dataset. The demo and live workflows use the same code. An example [input](../examples/synthetic-financial-data.json) and [output](../examples/sample-dashboard-output.json) are included.

Accounts are grouped by their Xero type, so no account codes are configured:

| Xero account type | Group |
|---|---|
| `REVENUE`, `SALES` | Revenue |
| `OTHERINCOME` | Other income |
| `DIRECTCOSTS` | Direct costs |
| `EXPENSE`, `OVERHEADS`, `DEPRECIATN` | Operating expenses |

If an account is missing from the chart, the report section title is used. An account that still cannot be grouped produces a warning on the page.

## Calculations

| Figure | Formula |
|---|---|
| Gross profit | Revenue − direct costs |
| Net profit | Gross profit + other income − operating expenses |
| Gross margin, net margin | Profit ÷ revenue |
| Expenses | Direct costs + operating expenses |
| Change on last year | (Now − same months last year) ÷ size of last year's figure |
| Cash in and out | Bank Summary received and spent, less transfers between own accounts |
| Days overdue | Today − due date, grouped as not yet due, 1–30, 31–60, 61–90, over 90 |
| Foreign currency documents | Amount due ÷ the exchange rate stored on the document |

## Checks

The line below the cards shows how many checks agree. Opening it lists them all. [`calculations.cjs`](../src/dashboard/calculations.cjs) decides the result.

| Check | Compared with | Allowed difference |
|---|---|---|
| Profit | Gross and net profit in Xero's Profit and Loss, 24 months | 0.05 |
| Tracking options | Xero's total for every account, 24 months. Only with a tracking category | 0.05 in total per month |
| Cash | Opening + in − out = closing in the Bank Summary, and each month opens where the last one closed, 12 months | 0.05 |
| Receivables | Accounts receivable in the Balance Sheet | 1.00 |
| Payables | Accounts payable in the Balance Sheet | 1.00 |

A difference in receivables or payables is not always an error. The Balance Sheet includes unapplied credit notes and overpayments, and revalues foreign currency, but the list of open invoices does not. Xero marks the two accounts itself (`SystemAccount`), so renaming them does not matter. A check that could not run is shown as not checked.

## Category selection

Two independent choices:

- **Financial views.** One or more. Cards needed by several views appear once.
- **Tracking.** Xero allows at most two active tracking categories, with names chosen by each organisation. The workflow reads them and the page adapts:

| Active categories in Xero | What the user sees |
|---|---|
| 0 | No tracking filter |
| 1 | The options of that category |
| 2 | A switch between the two, and the options of the chosen one |

## Error handling

| Situation | Result |
|---|---|
| Xero answers 429 | The remaining calls are skipped. Xero is not called again until its `Retry-After` has passed |
| Xero is unavailable (5xx or no answer) | A warning. The extract is marked partial and read again on the next visit, at least 90 seconds later |
| Another failed call, such as 403 | A warning |
| A profit and loss month is missing | The extract is incomplete and is not stored. The previous figures are shown with a notice |
| Another report is missing | The extract is stored, and the page shows a warning |
| No earlier figures exist | A 503 reply with the reason and the seconds to wait. For waits up to five minutes the page counts down and tries again, at most three times |
| Another basis or tracking category is chosen within 90 seconds of an extract | The same countdown. The previous figures stay on screen |
| Refresh within 90 seconds of the last one | Stored figures and a notice. Xero is not called |
| The workflow itself fails | The failure is written to `fpd_audit` |

## Deployment

You need n8n 2.x with data tables, a public HTTPS address for Xero's sign-in redirect (or `http://localhost` for local use), an SMTP server and permission to connect a Xero organisation. Tested with n8n 2.50.16.

### 1. Run n8n

Use n8n Cloud, or host it yourself. For Docker, copy `.env.example` to `.env`, fill it in and run:

```
docker volume create n8n_data
docker run -d --name n8n -p 5678:5678 --env-file .env -v n8n_data:/home/node/.n8n docker.n8n.io/n8nio/n8n:2.50.16
```

Put an HTTPS reverse proxy in front of it for anything other than local use. The tests run n8n from npm, so this Docker command is a starting point and has not been tested here.

### 2. Create the tables

Import `workflow/setup-data-tables.json`, change the address in **First manager**, execute it once, then delete or archive it.

### 3. Connect Xero

Follow [Xero integration](xero-integration.md#connect-your-organisation).

### 4. Create the other credentials

- **Dashboard signing secret**: type Crypto. Put a random value of at least 32 characters in the HMAC secret field, for example from `openssl rand -hex 32`. Changing it later signs everyone out.
- **SMTP account**: your mail server.

### 5. Import and publish

Import `workflow/financial-performance-dashboard.json`. Select the credentials on the nodes that show a warning, edit **Settings** (below), and publish. Open `/webhook/finance-dashboard`.

| Setting | Default | Meaning |
|---|---|---|
| `xeroTenantId` | `YOUR_XERO_TENANT_ID` | The Xero organisation to read |
| `timezone` | `Australia/Sydney` | Decides which month is the last complete one |
| `cacheHours` | `4` | How long an extract is reused |
| `emailFrom` | `no-reply@example.com` | Sender of sign-in codes |
| `aiCommentary` | `false` | Optional commentary, managers only |

### 6. Add users

Add rows to `fpd_users`: `email` in lower case, `name`, `role` (`viewer` or `manager`) and `active`.

| | Viewer | Manager |
|---|---|---|
| See all figures | Yes | Yes |
| Refresh from Xero | No | Yes |
| Ask for AI commentary, if switched on | No | Yes |

## Changing the code

Edit files in `src/`, then run `npm run build` and `npm test`, and import the new workflow. Do not edit the JSON by hand, because the next build replaces it.

## Technical limitations

- Workflow static data suits one organisation. Use a database for several organisations or many users.
- Static data is saved only by published workflows, not by test runs in the editor.
- Two people requesting a first extract at the same moment can both start one.
- Chart.js loads from a CDN with an integrity check. A blocked CDN means no charts; the tables still work.
