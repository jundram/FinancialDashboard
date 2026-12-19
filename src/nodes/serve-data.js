// Returns the stored extract. If a refresh failed or came too soon, says so and shows the previous figures.
const session = $('Check cache').first().json;
const store = $getWorkflowStaticData('global');
const dataset = (store.extracts || {})[session.key];
let attempt = null;
try { attempt = $('Store extract').first().json; } catch (e) { /* no extraction in this run */ }
if (!dataset) {
  const error = session.wait ? 'Xero was read moments ago. Please try again in ' + session.wait + ' seconds.' : 'Xero data could not be loaded. ' + (attempt ? attempt.dataset.warnings.slice(0, 2).join(' ') : '');
  return [{ json: { status: 503, body: { ok: false, error } } }];
}
const notice = attempt && !attempt.complete ? 'The refresh did not finish, so the previous figures are shown.' : session.wait ? 'Xero was read moments ago, so the stored figures are shown.' : '';
return [{ json: { status: 200, body: { ok: true, role: session.role, commentary: session.role === 'manager' && Boolean($('Settings').first().json.aiCommentary), notice, data: dataset } } }];
