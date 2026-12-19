# Changelog

## 1.0.0 (2026-12-19)

First public version: a generic, independently sanitised implementation.

### Carried over from the original concept
- n8n webhooks serving a dashboard and its API
- Xero as the financial source, accrual and cash basis, stored extracts, profit check
- Emailed sign-in codes, roles and audit log

### Improved
- One or more financial views at a time, with a dedicated payables view
- Tracking categories detected from Xero (none, one or two)
- Accounts grouped by Xero account type instead of configured codes
- Signing secret moved to an n8n credential, data tables referenced by name
- Credential-free demo workflow, standalone demo page and setup workflow
- CSV export, new colourful design
- Synthetic data, 18 unit tests and 11 end-to-end checks

### Left out
- Data sources other than Xero, manually entered costs and organisation-specific rules
- Transaction drill-down, forecasts, presentation mode, office file exports and administration screens
