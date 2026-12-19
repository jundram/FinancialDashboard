import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { runNode } from '../scripts/run-node.mjs';
const Calc = createRequire(import.meta.url)('../src/dashboard/calculations.cjs');

const raw = (params = {}) => structuredClone(runNode('load-synthetic-data', { items: [{ today: '2026-06-15', params }] })[0]);
const build = (input) => runNode('build-dataset', { items: [input] })[0];
const near = (a, b, message) => assert.ok(Math.abs(a - b) < 0.05, `${message || ''} ${a} vs ${b}`);

test('T01 calculated profit equals the profit in every Xero-format report, on both bases', () => {
  for (const basis of ['accrual', 'cash']) {
    const { complete, dataset } = build(raw({ basis }));
    assert.equal(complete, true);
    assert.equal(dataset.checks.length, 24);
    for (const c of dataset.checks) { near(c.netDifference, 0, c.period); near(c.grossDifference, 0, c.period); }
    assert.deepEqual(dataset.warnings, []);
  }
});
test('T02 tracking options add up to the organisation total', () => {
  const { dataset } = build(raw());
  const all = Calc.aggregate(dataset, [23], null);
  const parts = dataset.options.map((_, o) => Calc.aggregate(dataset, [23], new Set([o])).netProfit).reduce((a, b) => a + b, 0);
  near(parts, all.netProfit); near(all.netProfit, dataset.totals[23].netProfit);
});
test('T03 a failed profit and loss call marks the extract incomplete and is not counted as zero', () => {
  const input = raw(); input.responses.profitAndLoss[5] = { error: { message: '429 Too Many Requests' } };
  const { complete, dataset } = build(input);
  assert.equal(complete, false); assert.equal(dataset.totals[5], null);
  assert.match(dataset.warnings.join(), /429/);
  assert.equal(Calc.aggregate(dataset, [5, 6], null).missingMonths, 1);
});
test('T04 own-account transfers are removed from cash in and cash out, and the balance still rolls forward', () => {
  const input = raw(); const { dataset } = build(input);
  const row = input.responses.bankSummary[0].Reports[0].Rows[1].Rows.find((r) => r.RowType === 'SummaryRow');
  near(Number(row.Cells[2].Value) - dataset.cash.months[0].received, 25000);
  for (const m of dataset.cash.months) near(m.opening + m.received - m.spent, m.closing, m.key);
});
test('T05 organisation without tracking still works', () => {
  const input = raw(); const R = input.responses;
  R.trackingCategories = { TrackingCategories: [] }; R.categoryId = '';
  for (const p of R.profitAndLoss) for (const s of p.Reports[0].Rows) for (const r of s.RowType === 'Header' ? [s] : s.Rows) r.Cells = [r.Cells[0], r.Cells.at(-1)];
  const { complete, dataset } = build(input);
  assert.equal(complete, true); assert.equal(dataset.meta.category, null); assert.deepEqual(dataset.options, ['All activity']);
  for (const c of dataset.checks) near(c.netDifference, 0);
});
test('T06 two active categories are offered, archived ones are not', () => {
  const input = raw(); const list = input.responses.trackingCategories.TrackingCategories;
  list.push({ TrackingCategoryID: 'b', Name: 'Region', Status: 'ACTIVE' }, { TrackingCategoryID: 'c', Name: 'Old', Status: 'ARCHIVED' });
  assert.deepEqual(build(input).dataset.meta.categories.map((c) => c.name), ['Business Unit', 'Region']);
});
test('T07 ageing: due today is current, 1 and 31 days late fall in the right buckets, foreign currency is converted', () => {
  const input = raw(); const doc = (id, due, extra = {}) => ({ InvoiceID: id, Type: 'ACCREC', Status: 'AUTHORISED', Contact: { Name: 'X' }, DateString: '2026-01-01', DueDateString: due, AmountDue: 100, CurrencyCode: 'AUD', ...extra });
  input.responses.openInvoices = [{ Invoices: [doc('1', '2026-06-15'), doc('2', '2026-06-14'), doc('3', '2026-05-15'), doc('3', '2026-05-15'), doc('4', '2026-06-20', { CurrencyCode: 'USD', CurrencyRate: 0.5 }), doc('5', '2026-07-30', { DateString: '2026-06-30' })] }];
  const { receivables } = build(input).dataset;
  assert.deepEqual(receivables.buckets, { current: 300, days1to30: 100, days31to60: 100, days61to90: 0, over90: 0 });
  assert.equal(receivables.documents, 4);
});
test('T08 periods: financial year to date and the same months last year', () => {
  const { dataset } = build(raw()); // months run Jun 2024 to May 2026, year ends in June
  const fy = Calc.selectMonths(dataset, 'fy');
  assert.equal(dataset.months[fy.current[0]], '2025-07'); assert.equal(fy.current.length, 11);
  assert.equal(dataset.months[fy.previous[0]], '2024-07');
  assert.equal(Calc.selectMonths(dataset, 'm12').previous.length, 12);
});
test('T09 expense shares add to 100% and leave net credits out', () => {
  const s = Calc.expenseShares([{ name: 'a', amount: 60 }, { name: 'b', amount: 30 }, { name: 'c', amount: 10 }, { name: 'd', amount: -5 }], 2);
  near(s.slices.reduce((t, x) => t + x.share, 0), 1); assert.equal(s.slices.at(-1).name, 'Other'); assert.equal(s.credits.length, 1);
});
const status = (dataset) => Object.fromEntries(Calc.checks(dataset).map((c) => [c.key, c.status]));
const agreed = { profit: 'agrees', tracking: 'agrees', cash: 'agrees', receivables: 'agrees', payables: 'agrees' };
test('T22 cash check: a wrong closing balance and a gap between two months are both found, a currency gain is not an error', () => {
  const total = (input, month) => input.responses.bankSummary[month].Reports[0].Rows[1].Rows.find((r) => r.RowType === 'SummaryRow').Cells;
  assert.deepEqual(status(build(raw()).dataset), agreed);
  const closing = raw(); total(closing, 4)[4].Value = String(Number(total(closing, 4)[4].Value) + 10);
  assert.deepEqual(status(build(closing).dataset), { ...agreed, cash: 'differs' });
  const gap = raw(); for (const c of [1, 4]) total(gap, 11)[c].Value = String(Number(total(gap, 11)[c].Value) + 10);
  const found = Calc.checks(build(gap).dataset).find((c) => c.key === 'cash'); assert.deepEqual(found.off.map((m) => m.key), ['2026-05']);
  const currency = raw(); const cells = total(currency, 11); cells.splice(4, 0, { Value: '25.00' }); cells[5].Value = String(Number(cells[5].Value) + 25);
  assert.deepEqual(status(build(currency).dataset), agreed);
  const missing = raw(); missing.responses.bankSummary[5] = { error: '500' };
  assert.equal(Calc.checks(build(missing).dataset).find((c) => c.key === 'cash').tested, 11); assert.equal(status(build(missing).dataset).cash, 'agrees');
});
test('T23 tracking check: two errors that cancel out are found, although the profit still agrees', () => {
  const input = raw(); const [first, second] = input.responses.profitAndLoss[7].Reports[0].Rows.find((s) => s.Title === 'Less Operating Expenses').Rows;
  first.Cells[1].Value = String(Number(first.Cells[1].Value) + 50); second.Cells[1].Value = String(Number(second.Cells[1].Value) - 50);
  const { dataset } = build(input);
  assert.deepEqual(status(dataset), { ...agreed, tracking: 'differs' }); near(dataset.checks[7].trackingDifference, 100);
});
test('T24 receivables and payables are compared with the Balance Sheet, whatever the accounts are called', () => {
  const input = raw(); const rows = input.responses.balanceSheetToday.Reports[0].Rows.flatMap((s) => s.Rows || []);
  const debtors = rows.find((r) => r.Cells[0].Value === 'Accounts Receivable'); debtors.Cells[0].Value = 'Trade Debtors';
  assert.deepEqual(status(build(input).dataset), agreed);
  debtors.Cells[1].Value = String(Number(debtors.Cells[1].Value) - 300);
  const { dataset } = build(input); near(dataset.receivables.difference, 300); assert.deepEqual(status(dataset), { ...agreed, receivables: 'differs' });
  const unread = raw(); unread.responses.openBills = [{ error: '500' }]; assert.equal(status(build(unread).dataset).payables, 'unknown');
  const noSheet = raw(); noSheet.responses.balanceSheetToday = { error: '500' }; assert.equal(status(build(noSheet).dataset).receivables, 'unknown');
});
test('T25 more than 1,000 documents: every page is added up, repeats count once, and reaching the page limit is reported', () => {
  const page = (from, count) => ({ Invoices: Array.from({ length: count }, (_, i) => ({ InvoiceID: 'n' + (from + i), Type: 'ACCREC', Status: 'AUTHORISED', Contact: { Name: 'Client ' + (from + i) % 40 }, DateString: '2026-05-01', DueDateString: '2026-06-01', AmountDue: 10.1, CurrencyCode: 'AUD' })) });
  const input = raw(); input.responses.openInvoices = [page(0, 1000), page(1000, 1000), page(1995, 355)]; // five appear on two pages
  const { receivables, warnings } = build(input).dataset;
  assert.equal(receivables.documents, 2350); near(receivables.total, 23735); assert.deepEqual(warnings, []);
  near(Object.values(receivables.buckets).reduce((a, b) => a + b, 0), 23735); assert.equal(receivables.contacts.length, 6);
  input.responses.openInvoices = Array.from({ length: 10 }, (_, i) => page(i * 1000, 1000));
  const full = build(input).dataset; assert.equal(full.receivables.documents, 10000); assert.match(full.warnings.join(), /only the first 10000/); assert.equal(status(full).receivables, 'unknown');
});
