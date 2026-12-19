# Test cases

Last run: 19 December 2026, Node.js 24, n8n 2.50.16 on Windows 11. All automated tests passed.

## How to run

```
npm test
npm install --no-save n8n@2.50.16
npm run test:e2e
npm run test:e2e -- --slow
```

`--slow` adds E10, E14, E15 and E16, which wait for real time limits, and takes about six minutes more. The end-to-end run needs Node.js 22.13 or later. It creates its own temporary n8n and never touches an existing one.

## Unit tests

They run the same source files that are built into the workflow.

| ID | Checks | Result |
|---|---|---|
| T01 | Calculated profit equals the Xero-format report in 24 months, accrual and cash | Pass |
| T02 | Tracking options add up to the organisation total | Pass |
| T03 | A failed month marks the extract incomplete and is not counted as zero | Pass |
| T04 | Own-account transfers are removed, and balances still roll forward | Pass |
| T05 | An organisation without tracking works | Pass |
| T06 | Two active categories are offered, archived ones are not | Pass |
| T07 | Ageing groups, duplicates, future invoices and foreign currency | Pass |
| T08 | Financial year to date and the same months last year | Pass |
| T09 | Expense shares add to 100%, net credits left out | Pass |
| T10 | Unknown actions and malformed values are rejected | Pass |
| T11 | Codes go to active users only, same reply for everyone | Pass |
| T12 | At most three codes in 15 minutes | Pass |
| T13 | Wrong, expired, used and over-tried codes are refused | Pass |
| T14 | Sessions expire, and viewers cannot refresh or request commentary | Pass |
| T15 | Cache reuse, refresh spacing, and previous figures after a failed refresh | Pass |
| T16 | 24 complete months, chosen category, cash basis | Pass |
| T17 | Every connection and node reference exists | Pass |
| T18 | No credential IDs, tokens or real addresses. Xero is the only source and is only read | Pass |
| T19 | Figures that are not ready come with a waiting time, and a pause asked for by Xero is respected | Pass |
| T20 | A 429 stops the extraction and its `Retry-After` is stored | Pass |
| T21 | A temporary gap marks the extract partial, a permanent error does not | Pass |
| T22 | Cash check finds a wrong closing balance and a gap between months. A currency gain is not an error | Pass |
| T23 | Tracking check finds two errors that cancel out, although the profit agrees | Pass |
| T24 | Receivables and payables are compared with the Balance Sheet, also when the accounts are renamed | Pass |
| T25 | 2,350 invoices on three pages are added up, repeats count once, and reaching the 10,000 limit is reported | Pass |
| T26 | The current role counts, and a deactivated or removed user is signed out | Pass |

## End-to-end checks

The published workflows are imported into an empty n8n. Local stand-ins replace Xero and the mail server; only the Xero address, settings and credentials differ from the published file.

| ID | Checks | Result |
|---|---|---|
| E01 | All workflows import, including the unmodified live file | Pass |
| E02 | Setup creates the tables and first manager | Pass |
| E03 | The demo runs without credentials | Pass |
| E04 | No data without signing in, and Xero is not called | Pass |
| E05 | Only a registered address receives a code | Pass |
| E06 | Wrong code refused, right code works once, even when sent ten times together | Pass |
| E07 | Full extraction: 43 calls plus one repeated after the token is renewed, at most 3 at once, all read-only, all five checks agree, and an expired access token is renewed | Pass |
| E08 | Stored extract reused, early refresh does not call Xero | Pass |
| E09 | Commentary refused while switched off | Pass |
| E10 | Xero answers 429: previous figures shown with a notice | Pass |
| E11 | Sign-ins, extracts and a failed email appear in the audit table | Pass |
| E12 | The other basis, asked for too soon, gets a waiting time instead of calling Xero | Pass |
| E13 | Of 20 guesses sent together, at most five are judged | Pass |
| E14 | After the waiting time, the other basis loads | Pass |
| E15 | After a 429 the remaining calls are skipped, and Xero is left alone until `Retry-After` has passed | Pass |
| E16 | 2,350 open invoices are read from three pages and agree with the Balance Sheet | Pass |
| E17 | A changed role and a deactivated user take effect on the next request of an open session | Pass |

## Checked by hand in Chrome

| ID | Checks | Result |
|---|---|---|
| M01 | Views, periods, basis and tracking options update the page, with no console errors | Pass |
| M02 | With two tracking categories a switch appears | Pass |
| M03 | Phone width (390 px): no sideways scrolling | Pass |
| M05 | Choosing Cash too soon shows a countdown, then the cash figures. Choosing Accrual again cancels it | Pass |
| M04 | CSV export matches the monthly table | Pass |
| M06 | The checks line opens a table, also at phone width, and names the checks that differ or could not run | Pass |

## Not tested

| Item | What to do |
|---|---|
| A real Xero organisation and Xero's OAuth sign-in | Connect the Xero demo company. Compare one month with Xero's own Profit and Loss, and current cash with the Balance Sheet. Look at the five checks, above all receivables and payables with foreign currency |
| Writing AI commentary | Switch it on with your own credential and check every figure it mentions |
| A real mail provider | Sign in once and check that the code does not go to spam |
| Docker, n8n Cloud and other browsers | Import the demo workflow first |
