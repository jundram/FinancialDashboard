// Works out which Xero reports to request: 24 complete months of profit and loss.
// Uses the tracking category the person chose, or the first active one. An organisation without tracking still works.
const session = $('Check cache').first().json;
const timeZone = $('Settings').first().json.timezone || 'UTC';
const today = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const active = (($input.first().json.body || {}).TrackingCategories || []).filter((c) => c.Status === 'ACTIVE');
const category = active.find((c) => c.TrackingCategoryID === session.categoryId) || active[0];
const [year, month] = today.split('-').map(Number);
const iso = (d) => d.toISOString().slice(0, 10);
return Array.from({ length: 24 }, (_, i) => {
  const from = new Date(Date.UTC(year, month - 25 + i, 1));
  const to = iso(new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 0)));
  const query = { fromDate: iso(from), toDate: to, standardLayout: 'true' };
  if (category) query.trackingCategoryID = category.TrackingCategoryID;
  if (session.basis === 'cash') query.paymentsOnly = 'true';
  return { json: { key: iso(from).slice(0, 7), from: iso(from), to, today, basis: session.basis, categoryId: category ? category.TrackingCategoryID : '', query } };
});
