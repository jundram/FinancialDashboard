// Keeps complete extracts only, so a failed refresh never replaces good figures. At most four are kept.
const store = $getWorkflowStaticData('global');
const { complete, dataset } = $input.first().json;
const session = $('Check cache').first().json;
if (complete) {
  const extracts = { ...(store.extracts || {}), [session.key]: dataset };
  if (dataset.meta.category) extracts[session.basis + ':' + dataset.meta.category.id] = dataset;
  store.extracts = Object.fromEntries(Object.entries(extracts).sort((a, b) => Date.parse(b[1].meta.extractedAt) - Date.parse(a[1].meta.extractedAt)).slice(0, 4));
}
return [{ json: { complete, dataset, email: session.email, detail: (complete ? 'Complete' : 'Incomplete') + ' extract, ' + session.basis + ', ' + dataset.warnings.length + ' warnings' } }];
