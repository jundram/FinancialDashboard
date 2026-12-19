// Builds the prompt from stored totals only. Customer, supplier and bank account names are never sent.
const session = $('Check session').first().json;
const dataset = ($getWorkflowStaticData('global').extracts || {})[session.basis + ':' + (session.categoryId || 'default')];
if (!dataset) return [{ json: { ask: false, status: 409, body: { ok: false, error: 'Load the dashboard before asking for commentary.' } } }];
const names = ['revenue', 'directCosts', 'grossProfit', 'otherIncome', 'operatingExpenses', 'netProfit'];
const total = (from, to) => Object.fromEntries(names.map((n) => [n, Math.round(dataset.totals.slice(from, to).reduce((s, t) => s + (t ? t[n] : 0), 0))]));
const revenueByOption = dataset.options.map((name, o) => ({ name, revenue: Math.round(dataset.entries.filter((e) => e[0] >= 12 && e[1] === o && dataset.accounts[e[2]].section === 'revenue').reduce((s, e) => s + e[3], 0)) }));
const facts = { currency: dataset.meta.currency, basis: dataset.meta.basis, months: dataset.months.slice(12), latest12Months: total(12, 24), previous12Months: total(0, 12), revenueByTrackingOption: revenueByOption };
return [{ json: { ask: true, prompt: 'Write a short management commentary (about 150 words, plain text) on these figures. Use only the figures given. If they do not show why something changed, say so.\n\n' + JSON.stringify(facts) } }];
