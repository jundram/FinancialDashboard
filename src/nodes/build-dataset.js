// Turns raw Xero responses into one compact dataset for the dashboard.
// Every figure comes from a Xero report or document. Missing data becomes a warning, never an estimate.
const R = $input.first().json.responses;
const warnings = [];
const number = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const cents = (n) => Math.round(n * 100) / 100;
const failed = (r) => !r || Boolean(r.error) || r.Status === 'Error';
const reason = (r) => String((r && r.error && (r.error.message || r.error)) || 'no usable response').slice(0, 140);
const dateOf = (v) => { const m = /\/Date\((-?\d+)/.exec(String(v || '')); return m ? new Date(Number(m[1])).toISOString().slice(0, 10) : String(v || '').slice(0, 10); };
const reportOf = (r) => (!failed(r) && Array.isArray(r.Reports) && r.Reports[0] ? r.Reports[0] : null);

const organisation = ((R.organisation || {}).Organisations || [])[0] || {};
if (!organisation.Name) warnings.push('Organisation details: ' + reason(R.organisation));
const currency = organisation.BaseCurrency || '';

// Xero allows at most two active tracking categories. The page shows a switch only when there are two.
if (failed(R.trackingCategories)) warnings.push('Tracking categories: ' + reason(R.trackingCategories));
const categories = ((R.trackingCategories || {}).TrackingCategories || []).filter((c) => c.Status === 'ACTIVE').map((c) => ({ id: c.TrackingCategoryID, name: c.Name }));
const category = categories.find((c) => c.id === R.categoryId) || null;

// Classify by Xero account type, so no company-specific account codes are needed.
const SECTION = { REVENUE: 'revenue', SALES: 'revenue', OTHERINCOME: 'otherIncome', DIRECTCOSTS: 'directCosts', EXPENSE: 'operatingExpenses', OVERHEADS: 'operatingExpenses', DEPRECIATN: 'operatingExpenses' };
const sectionFromTitle = (title) => {
  const t = String(title || '').toLowerCase();
  if (/cost of sales|direct cost/.test(t)) return 'directCosts';
  if (/other income/.test(t)) return 'otherIncome';
  if (/income|revenue/.test(t)) return 'revenue';
  return /expense/.test(t) ? 'operatingExpenses' : null;
};
if (failed(R.accounts)) warnings.push('Chart of accounts: ' + reason(R.accounts));
const chart = new Map(((R.accounts || {}).Accounts || []).map((a) => [a.AccountID, a]));

const options = []; const accounts = []; const accountIndex = new Map();
const optionIndex = (name) => { let i = options.indexOf(name); if (i < 0) { options.push(name); i = options.length - 1; } return i; };
const entries = []; const totals = []; const checks = [];
let complete = R.profitAndLoss.length === R.periods.length;
R.periods.forEach((period, month) => {
  const report = reportOf(R.profitAndLoss[month]);
  if (!report) { complete = false; totals.push(null); warnings.push('Profit and loss ' + period.key + ': ' + reason(R.profitAndLoss[month])); return; }
  const header = (report.Rows || []).find((r) => r.RowType === 'Header').Cells.map((c) => c.Value);
  const last = header.length - 1;
  // With tracking the columns are: label, one per option, Unassigned, Total. Without it: label, amount.
  const columns = category && last > 1 ? header.slice(1, last).map(optionIndex) : [optionIndex('All activity')];
  const total = { revenue: 0, directCosts: 0, otherIncome: 0, operatingExpenses: 0 };
  let xeroGross = null; let xeroNet = null;
  for (const section of report.Rows) for (const row of section.Rows || []) {
    const label = String((row.Cells[0] || {}).Value || '');
    if (/^gross profit$/i.test(label)) xeroGross = number(row.Cells[last].Value);
    if (/^net profit$/i.test(label)) xeroNet = number(row.Cells[last].Value);
    const attribute = (row.Cells[0].Attributes || []).find((a) => a.Id === 'account');
    if (row.RowType !== 'Row' || !attribute) continue;
    const known = chart.get(attribute.Value) || {};
    const group = SECTION[known.Type] || sectionFromTitle(section.Title);
    if (!group) { warnings.push('Account not classified: ' + label); continue; }
    if (!accountIndex.has(attribute.Value)) { accountIndex.set(attribute.Value, accounts.length); accounts.push({ code: known.Code || '', name: label, section: group }); }
    columns.forEach((option, c) => {
      const amount = number((row.Cells[c + 1] || {}).Value);
      if (!amount) return;
      entries.push([month, option, accountIndex.get(attribute.Value), amount]);
      total[group] += amount;
    });
  }
  const grossProfit = cents(total.revenue - total.directCosts);
  const netProfit = cents(grossProfit + total.otherIncome - total.operatingExpenses);
  totals.push({ ...Object.fromEntries(Object.entries(total).map(([k, v]) => [k, cents(v)])), grossProfit, netProfit });
  // Xero leaves out the Gross Profit row when there are no direct costs, so a missing row is not a failure.
  checks.push({ period: period.key, grossDifference: xeroGross == null ? null : cents(grossProfit - xeroGross), netDifference: xeroNet == null ? null : cents(netProfit - xeroNet) });
});

// Xero's Bank Summary counts a transfer between own accounts as received and spent. Remove it from both.
const transferred = {};
if (failed(R.bankTransfers)) warnings.push('Bank transfers: ' + reason(R.bankTransfers) + '. Cash in and out may include transfers between own accounts.');
for (const t of (R.bankTransfers || {}).BankTransfers || []) {
  if (/DELETED|VOIDED/i.test(t.Status || '')) continue;
  const key = dateOf(t.DateString || t.Date).slice(0, 7);
  transferred[key] = (transferred[key] || 0) + number(t.Amount) / (number(t.CurrencyRate) || 1);
}
const cashMonths = [];
R.bankPeriods.forEach((period, i) => {
  const report = reportOf(R.bankSummary[i]);
  if (!report) { warnings.push('Bank summary ' + period.key + ': ' + reason(R.bankSummary[i])); return; }
  const row = report.Rows.flatMap((s) => s.Rows || []).find((r) => r.RowType === 'SummaryRow');
  const [opening, received, spent, closing] = row ? row.Cells.slice(1, 5).map((c) => number(c.Value)) : [0, 0, 0, 0];
  const own = transferred[period.key] || 0;
  cashMonths.push({ key: period.key, opening, received: cents(received - own), spent: cents(spent - own), closing });
});

const sheet = reportOf(R.balanceSheetToday); const balances = {};
if (!sheet) warnings.push('Balance sheet: ' + reason(R.balanceSheetToday));
else for (const row of sheet.Rows.flatMap((s) => s.Rows || [])) balances[String(row.Cells[0].Value || '').trim()] = number((row.Cells[1] || {}).Value);

// Open invoices and bills, aged by due date. Amounts are converted with the rate stored on the document.
const ageing = (pages, type, label) => {
  const result = { total: 0, buckets: { current: 0, days1to30: 0, days31to60: 0, days61to90: 0, over90: 0 }, documents: 0, contacts: [] };
  const contacts = {}; const seen = new Set();
  for (const page of pages || []) {
    if (failed(page)) { warnings.push(label + ': ' + reason(page)); continue; }
    for (const d of page.Invoices || []) {
      if (d.Type !== type || d.Status !== 'AUTHORISED' || seen.has(d.InvoiceID)) continue;
      seen.add(d.InvoiceID);
      const issued = dateOf(d.DateString || d.Date);
      if (issued > R.today) continue; // not yet owed
      const amount = number(d.AmountDue) / (d.CurrencyCode && d.CurrencyCode !== currency ? number(d.CurrencyRate) || 1 : 1);
      const late = Math.round((Date.parse(R.today) - Date.parse(dateOf(d.DueDateString || d.DueDate) || R.today)) / 86400000);
      const bucket = late <= 0 ? 'current' : late <= 30 ? 'days1to30' : late <= 60 ? 'days31to60' : late <= 90 ? 'days61to90' : 'over90';
      result.buckets[bucket] += amount; result.total += amount; result.documents += 1;
      const name = (d.Contact || {}).Name || 'No contact';
      const c = contacts[name] || (contacts[name] = { name, total: 0, overdue: 0 });
      c.total += amount; if (late > 0) c.overdue += amount;
    }
  }
  result.total = cents(result.total);
  for (const k of Object.keys(result.buckets)) result.buckets[k] = cents(result.buckets[k]);
  result.contacts = Object.values(contacts).map((c) => ({ name: c.name, total: cents(c.total), overdue: cents(c.overdue) })).sort((a, b) => b.total - a.total).slice(0, 6);
  return result;
};

const dataset = {
  meta: { organisation: organisation.Name || 'Xero organisation', currency, basis: R.basis, source: R.source, today: R.today, extractedAt: new Date().toISOString(), category, categories, financialYearEndMonth: organisation.FinancialYearEndMonth || null },
  months: R.periods.map((p) => p.key), options, accounts, entries, totals,
  cash: { current: sheet && 'Total Bank' in balances ? balances['Total Bank'] : null, months: cashMonths },
  receivables: ageing(R.openInvoices, 'ACCREC', 'Open invoices'),
  payables: ageing(R.openBills, 'ACCPAY', 'Open bills'),
  checks, warnings: [...new Set(warnings)],
};
return [{ json: { complete, dataset } }];
