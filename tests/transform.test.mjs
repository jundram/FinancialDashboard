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
