# Workflow documentation

![n8n workflow architecture](../diagrams/n8n-workflow-overview.png)

## Files

| File | Nodes | Purpose |
|---|---|---|
| `financial-performance-dashboard.json` | 62, plus 9 notes | The live workflow |
| `demo-workflow.json` | 8, plus 1 note | Synthetic data, no credentials |
| `setup-data-tables.json` | 6, plus 1 note | Creates the tables and first user. Run once |

The demo is a separate workflow so that people can try it before connecting anything.

## Live workflow, section by section

**1. Dashboard page.** `Open dashboard` receives the request, `Build page` holds the generated HTML, and `Serve page` returns it.

**2. API entry and settings.** `Settings` holds the non-secret configuration. `Read request` cleans every field and replaces malformed values. `Route by action` sends the request to one of three routes or rejects it.

**3. Sign-in code.**

| Node | Purpose |
|---|---|
| `Find user`, `Recent codes` | Look up the address, and count codes sent in the last 15 minutes |
| `Random for code` | Secure random value |
| `Prepare login code` | Decides whether to send. Maximum three codes in 15 minutes |
| `Hash login code` | HMAC-SHA256 with the signing secret |
| `Respond: code requested` | Answers before sending, with the same text for everyone |
| `Save login code`, `Email the code` | Only for active users |

**4. Verify code and start session.** `Check code` applies the rules: newest code, ten minutes, five attempts, single use. `Record attempt` saves only if the row still holds the attempt number that was read. If another guess came first, nothing is saved and the reply says nothing about the code. `New session token` creates a random token, and only its hash is saved by `Start session`.

**5. Permission and cache.**

| Node | Purpose |
|---|---|
| `Find session`, `Find session user`, `Check session` | Confirm on every request that the session is valid and the user is still active, and use their current role |
| `Route by permission` | Data, commentary or refusal |
| `Check cache` | Reads Xero if there is no extract, if it is older than `cacheHours` or partial, or if a manager asks. Never within 90 seconds of the last extract, or before Xero's `Retry-After` has passed |

**6. Xero data retrieval.**

| Node | Calls | Purpose |
|---|---|---|
| `Xero: organisation` | 1 | Name, currency, financial year end |
| `Xero: tracking categories` | 1 | Finds the active categories |
| `Limit hit at start?`, `Limit hit in reports?` | – | If Xero answered 429, skip the remaining calls |
| `Plan extraction` | – | Lists 24 complete months and the chosen category |
| `Xero: profit and loss` | 24 | One per month, with a column per tracking option |
| `Xero: chart of accounts` | 1 | Account types |
| `Xero: balance sheet` | 1 | Current bank total, and the receivables and payables balances for the checks |
| `Plan bank periods` | – | The latest 12 of those months |
| `Xero: bank summary` | 12 | Opening, received, spent and closing |
| `Xero: bank transfers` | 1 | To remove transfers between own accounts |
| `Xero: open invoices`, `Xero: open bills` | 1 each or more | Up to 1,000 documents a page and ten pages. Reaching that limit gives a warning |

**7. Transform, check and serve.** `Stop: rate limited` replaces the first two steps when Xero answered 429. `Collect responses` gathers everything, `Build dataset` calculates and checks, `Store extract` keeps complete extracts only, `Audit: Xero extract` records the result, and `Serve data` returns the newest good figures.

**8. Optional AI commentary.** Disabled. To use it, enable `Write commentary`, add an Anthropic credential and set `aiCommentary` to `true`. Read [what is sent](security-and-privacy.md#optional-ai-commentary) first. This branch has only been tested for being refused while it is off; no commentary has been generated.

**9. Failure log.** `On workflow error` runs when an execution fails and writes the failing node and message to `fpd_audit`.

## API

All requests are `POST` with a JSON body to `/webhook/finance-dashboard-api`.

| `action` | Other fields | Success | Refusal |
|---|---|---|---|
| `request` | `email` | 200, same message for any address | – |
| `verify` | `email`, `code` | 200 with `token` | 400 |
| `data` | `token`, `basis`, `categoryId`, `refresh` | 200 with `data`, `role`, `notice` | 401, 503 with `retryAfter` in seconds |
| `commentary` | `token`, `basis`, `categoryId` | 200 with `text` | 401, 403, 409, 502 |

Any other action returns 400.
