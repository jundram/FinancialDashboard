# Xero integration

Xero is the only financial data source. The workflow sends `GET` requests only and cannot change anything in Xero.

## Connect your organisation

1. Sign in to the [Xero developer portal](https://developer.xero.com/app/manage) and create a **Web app**.
2. Copy the **OAuth Redirect URL** that n8n shows in a new **OAuth2 API** credential, and add it to the Xero app. It must be HTTPS, or `http://localhost`.
3. In n8n, name the credential `Xero OAuth 2.0` and fill it in:

| Field | Value |
|---|---|
| Grant type | Authorization Code |
| Authorization URL | `https://login.xero.com/identity/connect/authorize` |
| Access token URL | `https://identity.xero.com/connect/token` |
| Client ID | `YOUR_XERO_CLIENT_ID` |
| Client secret | `YOUR_XERO_CLIENT_SECRET` |
| Scope | See below |
| Authentication | Header |

4. Select **Connect**, sign in to Xero and choose the organisation. Start with the Xero demo company.
5. Find the tenant ID: in a temporary workflow, send `GET https://api.xero.com/connections` with an HTTP Request node and this credential. Put `tenantId` in **Settings**, then delete the temporary workflow.

### Scopes

Request only these read scopes, on one line:

```
offline_access accounting.settings.read accounting.invoices.read accounting.banktransactions.read accounting.reports.profitandloss.read accounting.reports.balancesheet.read accounting.reports.banksummary.read
```

Xero is replacing its older broad scopes with these granular ones. Check the [scopes page](https://developer.xero.com/documentation/guides/oauth2/scopes/) for your app.

## OAuth 2.0 and tokens

The credential uses the authorisation code flow. Access tokens last 30 minutes, and `offline_access` provides a refresh token that expires after 60 unused days. n8n stores both encrypted and refreshes them. If the dashboard is not used for 60 days, reconnect the credential.

Tokens, client secrets and tenant IDs must never be put in Code nodes, the Settings node (except the tenant ID, in your own private copy), screenshots or Git.

## Endpoints

Base address: `https://api.xero.com/api.xro/2.0/`. Every call sends the `xero-tenant-id` header.

| Endpoint | Used for | Main parameters |
|---|---|---|
| `Organisation` | Name, currency, year end | |
| `TrackingCategories` | Active categories | |
| `Accounts` | Account types, and which accounts are receivables and payables | |
| `Reports/ProfitAndLoss` | Monthly results | `fromDate`, `toDate`, `trackingCategoryID`, `paymentsOnly` for cash basis, `standardLayout` |
| `Reports/BalanceSheet` | Current bank total, receivables and payables | `date`, `standardLayout` |
| `Reports/BankSummary` | Monthly cash | `fromDate`, `toDate` |
| `BankTransfers` | Own-account transfers | `where` on date |
| `Invoices` | Open invoices and bills | `where` on type, `Statuses=AUTHORISED`, `summaryOnly`, paging |

### Response shape

Xero reports are nested rows: a header, then sections whose rows hold cells. Account rows carry the account ID as an attribute, and the workflow uses that ID instead of the name. With a tracking category, the report has one column per option, then Unassigned and Total. Values below are synthetic:

```json
{
  "Reports": [{
    "ReportID": "ProfitAndLoss",
    "Rows": [
      { "RowType": "Header", "Cells": [{ "Value": "" }, { "Value": "Consulting" }, { "Value": "Unassigned" }, { "Value": "Total" }] },
      { "RowType": "Section", "Title": "Income", "Rows": [
        { "RowType": "Row", "Cells": [
          { "Value": "Service Revenue", "Attributes": [{ "Id": "account", "Value": "00000000-0000-4000-8000-000000000200" }] },
          { "Value": "1000.00" }, { "Value": "0.00" }, { "Value": "1000.00" }
        ] }
      ] }
    ]
  }]
}
```

## Tracking categories

Xero allows two active categories, and four including archived ones. See [category selection](technical-architecture.md#category-selection) for how the page adapts.

## Rate limits

| Xero limit | Value | How the workflow stays inside it |
|---|---|---|
| Calls at once, per organisation | 5 | Three at a time |
| Calls per minute, per organisation | 60 | About 43 per extract, one more for each extra 1,000 open invoices or bills, refreshes at least 90 seconds apart |
| Calls per day, per organisation | 1,000 or 5,000, depending on the app's plan | Extracts are reused for four hours |
| Calls per minute, per app | 10,000 | Not reached |

One basis for one tracking category uses about 258 calls a day if it is requested again every time the four hours end. Using both bases doubles that. Raise `cacheHours` on a 1,000-call plan. Limits change, so check the [current page](https://developer.xero.com/documentation/guides/oauth2/limits/).

## Errors

| Reply | Meaning | What happens |
|---|---|---|
| 401 | Token expired or revoked | n8n refreshes it once. If that fails, reconnect the credential |
| 403 | Wrong tenant ID or missing scope | Warning with the message. Correct **Settings** or the scopes |
| 429 | Rate limit | The remaining calls are skipped and the previous figures shown. Xero is not called again until its `Retry-After` has passed, or for 60 seconds if it sends none. The monthly reports run in batches, so calls already planned in that step are still sent |
| 5xx | Xero is unavailable | Previous figures or a warning, and another extract on the next visit |
