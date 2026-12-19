// Produces Xero-shaped API responses for a fictional company (Demo Finance Company).
// Every name and figure is generated here. Nothing is read from Xero or any other system.
const input = $input.first().json || {};
const params = input.params || {};
const basis = params.basis === 'cash' ? 'cash' : 'accrual';
const today = /^\d{4}-\d{2}-\d{2}$/.test(String(input.today || '')) ? input.today : new Date().toISOString().slice(0, 10);

// Small seeded generator, so the same date always gives the same figures.
let seed = 20417;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const vary = (amount, spread) => amount * (1 + (random() - 0.5) * 2 * spread);
const cents = (n) => Math.round(n * 100) / 100;
const text = (n) => cents(n).toFixed(2);
const iso = (d) => d.toISOString().slice(0, 10);
const [ty, tm] = today.split('-').map(Number);
const periods = [];
for (let back = 24; back >= 1; back--) {
  const from = new Date(Date.UTC(ty, tm - 1 - back, 1));
  periods.push({ key: iso(from).slice(0, 7), from: iso(from), to: iso(new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 0))) });
}

const CATEGORY = { id: '00000000-0000-4000-8000-000000000001', name: 'Business Unit' };
const OPTIONS = ['Consulting', 'Subscriptions', 'Training', 'Support'];
const accountId = (code) => '00000000-0000-4000-8000-000000000' + code;
const ACCOUNTS = [
  ['200', 'Sales', 'REVENUE'], ['270', 'Interest Income', 'OTHERINCOME'],
  ['310', 'Cost of Services', 'DIRECTCOSTS'], ['320', 'Hosting and Licences', 'DIRECTCOSTS'],
  ['400', 'Advertising', 'EXPENSE'], ['412', 'Professional Fees', 'EXPENSE'], ['416', 'Depreciation', 'DEPRECIATN'],
  ['469', 'Rent', 'OVERHEADS'], ['477', 'Wages and Salaries', 'EXPENSE'], ['485', 'Software', 'EXPENSE'], ['493', 'Travel', 'EXPENSE'],
  ['610', 'Accounts Receivable', 'CURRENT', 'DEBTORS'], ['800', 'Accounts Payable', 'CURRLIAB', 'CREDITORS'],
].map(([Code, Name, Type, SystemAccount = '']) => ({ AccountID: accountId(Code), Code, Name, Type, SystemAccount, Status: 'ACTIVE' }));

// Amount per month, option and account. Column 4 is "Unassigned": shared overheads with no tracking option.
const START = [148000, 96000, 52000, 61000];
const GROWTH = [0.006, 0.021, 0.004, 0.011];
const SEASON = [0.93, 0.98, 1.04, 1.0, 1.03, 1.09, 0.97, 0.98, 1.02, 1.05, 1.06, 0.9];
const accrual = periods.map((p, m) => {
  const season = SEASON[Number(p.key.slice(5)) - 1];
  const revenue = START.map((base, o) => vary(base * Math.pow(1 + GROWTH[o], m) * season, 0.055));
  const row = {};
  row['200'] = [...revenue, 0];
  row['270'] = [0, 0, 0, 0, vary(1900, 0.2)];
  row['310'] = [revenue[0] * 0.41, revenue[1] * 0.08, revenue[2] * 0.46, revenue[3] * 0.34, 0].map((v) => vary(v, 0.06));
  row['320'] = [revenue[0] * 0.02, revenue[1] * 0.19, revenue[2] * 0.03, revenue[3] * 0.07, 0].map((v) => vary(v, 0.05));
  row['400'] = [3800, 8200, 4600, 1200, 2400].map((v) => vary(v, 0.22));
  row['412'] = [0, 0, 0, 0, vary(8900, 0.18)];
  row['416'] = [0, 0, 0, 0, 5200];
  row['469'] = [0, 0, 0, 0, m < 12 ? 17500 : 18400];
  row['477'] = [21000, 18500, 9800, 14200, 47000].map((v) => vary(v * Math.pow(1.005, m), 0.025));
  row['485'] = [1800, 5200, 900, 1700, 4300].map((v) => vary(v, 0.09));
  row['493'] = [3600, 900, 2500, 500, 1100].map((v) => vary(v, 0.3));
  return row;
});
// Cash basis: part of each month's activity is settled in the following month.
const ledger = basis === 'accrual' ? accrual : accrual.map((row, m) => {
  const before = accrual[Math.max(0, m - 1)];
  return Object.fromEntries(Object.keys(row).map((code) => [code, row[code].map((v, o) => 0.68 * v + 0.32 * before[code][o])]));
});

const sum = (list) => list.reduce((a, b) => a + b, 0);
const line = (account, values) => {
  const rounded = values.map(cents);
  return { RowType: 'Row', Cells: [{ Value: account.Name, Attributes: [{ Id: 'account', Value: account.AccountID }] }, ...rounded.map((v) => ({ Value: text(v) })), { Value: text(sum(rounded)) }], amounts: rounded };
};
const strip = (row) => ({ RowType: row.RowType, Cells: row.Cells });
const profitAndLoss = ledger.map((row) => {
  const rowsFor = (types) => ACCOUNTS.filter((a) => types.includes(a.Type)).map((a) => line(a, row[a.Code]));
  const income = rowsFor(['REVENUE']); const direct = rowsFor(['DIRECTCOSTS']); const other = rowsFor(['OTHERINCOME']); const operating = rowsFor(['EXPENSE', 'OVERHEADS', 'DEPRECIATN']);
  const total = (rows) => [0, 1, 2, 3, 4].map((o) => sum(rows.map((r) => r.amounts[o])));
  const gross = total(income).map((v, o) => v - total(direct)[o]);
  const net = gross.map((v, o) => v + total(other)[o] - total(operating)[o]);
  const summary = (label, values) => ({ RowType: 'Row', Cells: [{ Value: label }, ...values.map((v) => ({ Value: text(v) })), { Value: text(sum(values)) }] });
  return { Status: 'OK', Reports: [{ ReportID: 'ProfitAndLoss', Rows: [
    { RowType: 'Header', Cells: ['', ...OPTIONS, 'Unassigned', 'Total'].map((Value) => ({ Value })) },
    { RowType: 'Section', Title: 'Income', Rows: income.map(strip) },
    { RowType: 'Section', Title: 'Less Cost of Sales', Rows: direct.map(strip) },
    { RowType: 'Section', Title: '', Rows: [summary('Gross Profit', gross)] },
    { RowType: 'Section', Title: 'Plus Other Income', Rows: other.map(strip) },
    { RowType: 'Section', Title: 'Less Operating Expenses', Rows: operating.map(strip) },
    { RowType: 'Section', Title: '', Rows: [summary('Net Profit', net)] },
  ] }] };
});

// Bank summary for the latest 12 months. A monthly transfer between the two accounts is included on purpose:
// Xero reports it as both received and spent, and the transformation has to remove it.
const revenueOf = (m) => sum(accrual[m]['200']);
const costOf = (m) => sum(Object.keys(accrual[m]).filter((c) => !['200', '270', '416'].includes(c)).map((c) => sum(accrual[m][c])));
const bankPeriods = periods.slice(-12);
const TRANSFER = 25000;
let operating = 468000; let savings = 310000;
const transfers = [];
const closings = [];
const bankSummary = bankPeriods.map((p, i) => {
  const m = i + 12;
  const received = cents(vary(0.6 * revenueOf(m) + 0.4 * revenueOf(m - 1), 0.05));
  const spent = cents(vary(0.75 * costOf(m) + 0.25 * costOf(m - 1), 0.03) + 14000);
  const interest = cents(accrual[m]['270'][4]);
  const rows = [
    ['Operating Account', operating, received, spent + TRANSFER, cents(operating + received - spent - TRANSFER)],
    ['Savings Account', savings, interest + TRANSFER, 0, cents(savings + interest + TRANSFER)],
  ];
  operating = rows[0][4]; savings = rows[1][4]; closings.push(cents(operating + savings));
  transfers.push({ DateString: p.key + '-15T00:00:00', Amount: TRANSFER, CurrencyRate: 1, FromBankAccount: { Name: 'Operating Account' }, ToBankAccount: { Name: 'Savings Account' } });
  const cells = (values) => values.map((v, c) => ({ Value: c ? text(v) : v }));
  return { Status: 'OK', Reports: [{ ReportID: 'BankSummary', Rows: [
    { RowType: 'Header', Cells: ['Bank Accounts', 'Opening Balance', 'Cash Received', 'Cash Spent', 'Closing Balance'].map((Value) => ({ Value })) },
    { RowType: 'Section', Title: '', Rows: [...rows.map((r) => ({ RowType: 'Row', Cells: cells(r) })), { RowType: 'SummaryRow', Cells: cells(['Total', ...[1, 2, 3, 4].map((c) => sum(rows.map((r) => r[c])))]) }] },
  ] }] };
});

const addDays = (days) => { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + days); return iso(d); };
const documents = (names, type, offsets, size) => names.flatMap((name, n) => offsets.map((offset, k) => ({ name, offset: offset + n * 3, k, n })))
  .filter(() => random() > 0.28)
  .map((d, i) => { const due = addDays(d.offset); const amount = cents(vary(size * (1 + (d.n % 3) * 0.45), 0.4)); return { InvoiceID: type + '-' + i, InvoiceNumber: (type === 'ACCREC' ? 'INV-' : 'BILL-') + String(1001 + i), Type: type, Status: 'AUTHORISED', Contact: { Name: d.name }, DateString: addDays(d.offset - 30) + 'T00:00:00', DueDateString: due + 'T00:00:00', Total: amount, AmountDue: amount, CurrencyCode: 'AUD', CurrencyRate: 1 }; });
const invoices = documents(['Example Client A', 'Example Client B', 'Example Client C', 'Example Client D', 'Example Client E', 'Example Client F'], 'ACCREC', [24, 9, -14, -41, -78, -104], 14500);
const bills = documents(['Example Supplier A', 'Example Supplier B', 'Example Supplier C', 'Example Supplier D', 'Example Supplier E'], 'ACCPAY', [26, 12, 3, -10, -37], 8200);

const balanceSheet = (columns) => {
  const rowsOf = (label, key, code) => ({ RowType: 'Row', Cells: [code ? { Value: label, Attributes: [{ Id: 'account', Value: accountId(code) }] } : { Value: label }, ...columns.map((c) => ({ Value: text(c[key]) }))] });
  columns.forEach((c) => { c.assets = c.bank + c.ar + c.fixed; c.liabilities = c.ap + c.loan; c.net = c.assets - c.liabilities; });
  return { Status: 'OK', Reports: [{ ReportID: 'BalanceSheet', Rows: [
    { RowType: 'Header', Cells: [{ Value: '' }, ...columns.map((c) => ({ Value: c.label }))] },
    { RowType: 'Section', Title: 'Bank', Rows: [rowsOf('Total Bank', 'bank')] },
    { RowType: 'Section', Title: 'Current Assets', Rows: [rowsOf('Accounts Receivable', 'ar', '610')] },
    { RowType: 'Section', Title: '', Rows: [rowsOf('Total Assets', 'assets')] },
    { RowType: 'Section', Title: 'Current Liabilities', Rows: [rowsOf('Accounts Payable', 'ap', '800')] },
    { RowType: 'Section', Title: '', Rows: [rowsOf('Total Liabilities', 'liabilities')] },
    { RowType: 'Section', Title: '', Rows: [rowsOf('Net Assets', 'net')] },
  ] }] };
};
const owed = (list) => sum(list.filter((d) => d.DateString.slice(0, 10) <= today).map((d) => d.AmountDue));
const balanceSheetToday = balanceSheet([{ label: today, bank: closings[11] + 16240.5, ar: owed(invoices), ap: owed(bills), fixed: 186000, loan: 240000 }]);

return [{ json: { responses: {
  source: 'synthetic', basis, categoryId: CATEGORY.id, today, periods, bankPeriods,
  organisation: { Organisations: [{ Name: 'Demo Finance Company', BaseCurrency: 'AUD', FinancialYearEndMonth: 6 }] },
  trackingCategories: { TrackingCategories: [{ TrackingCategoryID: CATEGORY.id, Name: CATEGORY.name, Status: 'ACTIVE', Options: OPTIONS.map((Name) => ({ Name, Status: 'ACTIVE' })) }] },
  accounts: { Accounts: ACCOUNTS }, profitAndLoss, balanceSheetToday, bankSummary,
  bankTransfers: { BankTransfers: transfers }, openInvoices: [{ Invoices: invoices }], openBills: [{ Invoices: bills }],
} } }];
