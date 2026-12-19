// Gathers the Xero responses into one object, in the same shape the synthetic demo data uses.
// Temporary failures (rate limit, Xero unavailable, no connection) are counted, so the extract is read again soon.
let temporary = 0; let retryAfter = 0;
const open = (r) => {
  const status = Number(r.statusCode || 0);
  if (status >= 200 && status < 300) return r.body || {};
  if (!status || status === 429 || status >= 500) temporary += 1;
  if (status === 429) retryAfter = Math.max(60, retryAfter, Number((r.headers || {})['retry-after']) || 0);
  const detail = (r.body || {}).Detail || (r.body || {}).Message || (r.body || {}).Title || (r.error && (r.error.message || r.error)) || '';
  return { error: (status ? 'Xero answered ' + status : 'No answer from Xero') + (detail ? ' (' + String(detail).slice(0, 100) + ')' : '') };
};
const all = (node) => $(node).all().map((i) => i.json);
const xero = (node) => all('Xero: ' + node).map(open);
const plan = all('Plan extraction');
const period = ({ key, from, to }) => ({ key, from, to });
const responses = {
  source: 'xero', basis: plan[0].basis, categoryId: plan[0].categoryId, today: plan[0].today,
  periods: plan.map(period), bankPeriods: all('Plan bank periods').map(period),
  organisation: xero('organisation')[0], trackingCategories: xero('tracking categories')[0], accounts: xero('chart of accounts')[0],
  profitAndLoss: xero('profit and loss'), balanceSheetToday: xero('balance sheet')[0], bankSummary: xero('bank summary'),
  bankTransfers: xero('bank transfers')[0], openInvoices: xero('open invoices'), openBills: xero('open bills'),
};
return [{ json: { responses, temporary, retryAfter } }];
