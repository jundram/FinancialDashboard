// Reads Xero only when the stored extract is too old or incomplete, or when a manager asks for a refresh.
// An extract uses about 43 calls and Xero allows 60 a minute, so extracts are spaced 90 seconds apart.
// If Xero has asked for a longer pause (Retry-After), that is respected too.
const MIN_SECONDS = 90;
const store = $getWorkflowStaticData('global');
const session = $input.first().json;
const maxAge = Number($('Settings').first().json.cacheHours || 4) * 3600000;
const key = session.basis + ':' + (session.categoryId || 'default');
const cached = (store.extracts || {})[key];
const nextAllowed = Math.max(Number(store.lastExtract || 0) + MIN_SECONDS * 1000, Number(store.pausedUntil || 0));
const wait = Math.ceil((nextAllowed - Date.now()) / 1000);
const wanted = !cached || cached.meta.partial || Date.now() - Date.parse(cached.meta.extractedAt) > maxAge || session.refresh;
const extract = Boolean(wanted && wait <= 0);
if (extract) store.lastExtract = Date.now();
return [{ json: { ...session, key, extract, wait: wanted && !extract ? wait : 0 } }];
