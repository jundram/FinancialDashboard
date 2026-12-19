# Security and privacy

## How this repository was sanitised

The project was rebuilt as a generic equivalent. Nothing was exported from a production system into this repository.

- The organisation, customers, suppliers, accounts and amounts are invented by [`load-synthetic-data.js`](../src/nodes/load-synthetic-data.js).
- Workflows contain no credential IDs, pinned data, saved state or execution history.
- Addresses use `example.com`, and Xero values are placeholders.
- Grouping relies on Xero's standard account types. No organisation's own rules are included.
- [Tests T17 and T18](../tests/test-cases.md) check the workflow files for credentials, tokens, real addresses and other data sources.

## Controls

| Risk | Control |
|---|---|
| Stolen password | None exist. Codes are emailed, last 10 minutes and work once |
| Guessing a code | Five attempts per code, three codes in 15 minutes |
| Finding out who has access | The same reply for every address |
| A leaked sign-in table | Codes and tokens are stored as HMAC-SHA256 hashes. The secret is in a credential |
| Stolen session | 256-bit random token, kept only in the page's memory, ends after 24 hours |
| Opening the API directly | Session and role are checked on every request |
| Harmful input | Every field is cleaned, and text is escaped before it is shown |
| Changes to Xero data | Read scopes and `GET` requests only |
| Data in execution logs | Successful executions are not saved |
| Modified chart library | Fixed version with an integrity check |

## Where data is kept

| Data | Location | Kept for |
|---|---|---|
| Financial extracts, including the six largest customer and supplier balances | Workflow static data in your n8n | Until replaced |
| Users | `fpd_users` | Until you remove them |
| Code and session hashes | `fpd_auth` | Until you remove them. Expired rows do not work |
| Sign-ins, extracts, failures | `fpd_audit` | Until you remove them |
| Failed executions | n8n execution log. May contain financial data | Your n8n setting |

Anyone who can edit the workflow can see this data, so limit n8n access. Do not publish an export of a workflow you have used: remove the tenant ID and saved state first.

## Optional AI commentary

Off by default. When switched on, it sends Anthropic the 12-month totals, currency, basis and **revenue by tracking option, including the option names**. It never sends customer, supplier or account names. If your tracking options are names of people or confidential projects, leave it off.

## Known limitations

- Setting a user to inactive stops new codes but does not end a session that is already open. To remove access immediately, also delete their rows in `fpd_auth`. The same applies to changing a role.
- There is no limit per IP address. Add one at your reverse proxy.
- Anyone with access to a user's mailbox can sign in as that user.
- All signed-in users see every figure. Access cannot be limited to one tracking option.

## Before going live

- [ ] HTTPS only, and a unique `N8N_ENCRYPTION_KEY` that is backed up safely
- [ ] A new random signing secret
- [ ] The minimum Xero scopes
- [ ] n8n editor access limited, with two-factor authentication
- [ ] A short retention period for failed executions
- [ ] Tested with the Xero demo company first
