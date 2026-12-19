// Keeps complete extracts only, so a failed refresh never replaces good figures. At most four are kept.
// An extract with a temporary gap (for example one bank report) is kept but marked, so the next visit reads Xero again.
const store = $getWorkflowStaticData('global');
const { complete, dataset } = $input.first().json;
const session = $('Check cache').first().json;
let calls = $input.first().json;
try { calls = $('Collect responses').first().json; } catch (e) { /* stopped early by the rate limit */ }
if (calls.retryAfter) store.pausedUntil = Date.now() + calls.retryAfter * 1000;
if (complete) {
  dataset.meta.partial = calls.temporary > 0;
  const extracts = { ...(store.extracts || {}), [session.key]: dataset };
  if (dataset.meta.category) extracts[session.basis + ':' + dataset.meta.category.id] = dataset;
  store.extracts = Object.fromEntries(Object.entries(extracts).sort((a, b) => Date.parse(b[1].meta.extractedAt) - Date.parse(a[1].meta.extractedAt)).slice(0, 4));
}
return [{ json: { complete, dataset, email: session.email, detail: (complete ? 'Complete' : 'Incomplete') + ' extract, ' + session.basis + ', ' + dataset.warnings.length + ' warnings' } }];
