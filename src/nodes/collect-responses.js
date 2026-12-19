// Gathers the Xero responses into one object, in the same shape the synthetic demo data uses.
const all = (node) => $(node).all().map((i) => i.json);
const plan = all('Plan extraction');
const period = ({ key, from, to }) => ({ key, from, to });
return [{ json: { responses: {
  source: 'xero', basis: plan[0].basis, categoryId: plan[0].categoryId, today: plan[0].today,
  periods: plan.map(period), bankPeriods: all('Plan bank periods').map(period),
  organisation: all('Xero: organisation')[0], trackingCategories: all('Xero: tracking categories')[0], accounts: all('Xero: chart of accounts')[0],
  profitAndLoss: all('Xero: profit and loss'), balanceSheetToday: all('Xero: balance sheet')[0], bankSummary: all('Xero: bank summary'),
  bankTransfers: all('Xero: bank transfers')[0], openInvoices: all('Xero: open invoices'), openBills: all('Xero: open bills'),
} } }];
