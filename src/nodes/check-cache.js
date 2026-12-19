// Reads Xero only when the stored extract is too old or a manager asks for a refresh.
// A refresh uses about 45 calls and Xero allows 60 a minute, so refreshes are spaced 90 seconds apart.
const MIN_SECONDS = 90;
const store = $getWorkflowStaticData('global');
const session = $input.first().json;
const maxAge = Number($('Settings').first().json.cacheHours || 4) * 3600000;
const key = session.basis + ':' + (session.categoryId || 'default');
const cached = (store.extracts || {})[key];
const wait = Math.ceil((Number(store.lastExtract || 0) + MIN_SECONDS * 1000 - Date.now()) / 1000);
const wanted = !cached || Date.now() - Date.parse(cached.meta.extractedAt) > maxAge || session.refresh;
const extract = wanted && wait <= 0;
if (extract) store.lastExtract = Date.now();
return [{ json: { ...session, key, extract, wait: wanted && !extract ? wait : 0 } }];
