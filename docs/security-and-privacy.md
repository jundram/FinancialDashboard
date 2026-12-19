# Security and privacy

## What this repository contains

Source code, documentation and synthetic data only.

- The organisation, customers, suppliers, accounts and amounts are invented by [`load-synthetic-data.js`](../src/nodes/load-synthetic-data.js).
- Workflows contain no credential IDs, pinned data, saved state or execution history.
- Addresses use `example.com`, and Xero values are placeholders.
- Accounts are grouped by Xero's standard account types.
- [Tests T17 and T18](../tests/test-cases.md) check the workflow files for credentials, tokens, real addresses and other data sources.

## Controls

| Risk | Control |
|---|---|
| Stolen password | None exist. Codes are emailed, last 10 minutes and work once |
| Guessing a code | Five attempts per code, three codes and 15 attempts in 15 minutes. Each attempt is claimed in the database before it is answered, so guesses sent together cannot share one |
| Finding out who has access | The same reply for every address |
| A leaked sign-in table | Codes and tokens are stored as HMAC-SHA256 hashes. The secret is in a credential |
| Stolen session | 256-bit random token, kept only in the page's memory, ends after 24 hours |
| Opening the API directly | Session and role are checked on every request |
| Someone leaves or changes role | The user is looked up on every request. Setting `active` to false, removing the row or changing the role takes effect on their next request |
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

- Figures already on someone's screen stay there until the page is closed, even after their access is removed.
- There is no limit per IP address. Add one at your reverse proxy.
- Code requests sent at the same moment can exceed three emails. The limit of 15 attempts still applies.
- Anyone with access to a user's mailbox can sign in as that user.
- All signed-in users see every figure. Access cannot be limited to one tracking option.

## Before going live

- [ ] HTTPS only, and a unique `N8N_ENCRYPTION_KEY` that is backed up safely
- [ ] A new random signing secret
- [ ] The minimum Xero scopes
- [ ] n8n editor access limited, with two-factor authentication
- [ ] A short retention period for failed executions
- [ ] Tested with the Xero demo company first
