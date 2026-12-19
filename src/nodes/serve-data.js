// Returns the stored extract. If a refresh failed or came too soon, says so and shows the previous figures.
// With nothing stored, the reply says how many seconds to wait, and the page tries again by itself.
const MIN_SECONDS = 90;
const session = $('Check cache').first().json;
const store = $getWorkflowStaticData('global');
const dataset = (store.extracts || {})[session.key];
let attempt = null;
try { attempt = $('Store extract').first().json; } catch (e) { /* no extraction in this run */ }
if (!dataset) {
  const nextAllowed = Math.max(Number(store.lastExtract || 0) + MIN_SECONDS * 1000, Number(store.pausedUntil || 0));
  const retryAfter = session.wait || Math.max(1, Math.ceil((nextAllowed - Date.now()) / 1000));
  const error = session.wait ? 'Xero limits how often it can be read.' : 'Xero data could not be loaded. ' + (attempt ? attempt.dataset.warnings.slice(0, 2).join(' ') : '');
  return [{ json: { status: 503, body: { ok: false, error: error.trim(), retryAfter } } }];
}
const notice = attempt && !attempt.complete ? 'The refresh did not finish, so the previous figures are shown.' : session.wait ? 'Xero was read moments ago, so the stored figures are shown.' : '';
return [{ json: { status: 200, body: { ok: true, role: session.role, commentary: session.role === 'manager' && Boolean($('Settings').first().json.aiCommentary), notice, data: dataset } } }];
