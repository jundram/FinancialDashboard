# Business overview

## The problem

Accounting software holds the figures managers need, but answering a simple question often means exporting several reports, joining them in a spreadsheet and repeating this every month. The copies go out of date, formulas differ between people, and everyone who needs an answer needs accounting access.

## Objectives

- Give managers one current view of performance without access to the accounting system.
- Use the accounting system as the only source, so figures can be traced back to it.
- Let each person choose the views they need.
- Show clearly when data is missing, instead of showing a wrong number.

## Solution

An n8n workflow reads Xero, calculates the figures, checks them against Xero's own totals and serves a dashboard. The steps are shown in the [business process flow](../diagrams/business-process-flow.png).

| View | Question it answers |
|---|---|
| Financial Overview | How is the organisation doing overall? |
| Revenue Performance | Where does revenue come from, and is it growing? |
| Expense Analysis | What do we spend on, and what changed since last year? |
| Profitability | Which tracking options earn gross profit? How are margins moving? |
| Cash Flow | What came in, what went out, what is in the bank? |
| Accounts Receivable | Who owes us, and how late are they? |
| Accounts Payable | What do we owe, and what is overdue? |
| Monthly Performance | What is the profit and loss for each month? |

## Measuring value

No benefit has been measured for this project, so none is claimed. An organisation adopting it could record these before and after:

| Measure | How |
|---|---|
| Time to prepare the monthly report | Hours per month, from a short time log |
| Age of figures at the meeting | Days between the data date and the meeting |
| Corrections after publishing | Number per month |
| Overdue receivables | Share of receivables over 30 days late |
| Use | Sign-ins per week, from the audit table |
| Reliability | Incomplete extracts as a share of all extracts, from the audit table |

## Limitations

- One Xero organisation per workflow.
- 24 complete months of profit and loss and 12 of cash. The current month is left out because it is incomplete.
- Receivables, payables and cash are for the whole organisation. Tracking options do not filter them.
- Customer and supplier tables show the six largest balances.
- Open invoices and bills exclude unapplied credit notes, prepayments and overpayments, so totals can differ from Xero's aged reports. The page shows any difference from the Balance Sheet.
- At most 10,000 open invoices and 10,000 open bills are read. The page warns when that limit is reached.

## Future improvements

Not built. Listed in suggested order:

1. **Budget vs actual.** Xero offers a Budget Summary report. It is only useful when the organisation keeps budgets in Xero, so it was left out of this version.
2. **Transaction drill-down** from a figure to the Xero documents behind it.
3. **Scheduled reports** by email.
4. **Several Xero organisations** in one dashboard.
5. **User administration screen.** Users are currently managed in an n8n data table.
