// Confirms the session and decides what this person may do.
// The user is looked up on every request, so deactivating someone or changing their role works immediately.
// viewer: read. manager: read, refresh from Xero and request commentary.
const request = $('Read request').first().json;
const session = $('Find session').all().map((i) => i.json).find((r) => r.id != null && Number(r.expiresAt) > request.now);
const user = session && $input.all().map((i) => i.json).find((u) => u.id != null && String(u.email || '').toLowerCase() === session.email && u.active !== false);
if (!user) return [{ json: { route: 'stop', status: 401, body: { ok: false, error: 'Your session has ended. Please sign in again.' } } }];
const role = user.role === 'manager' ? 'manager' : 'viewer';
if (request.action === 'commentary' && (role !== 'manager' || !$('Settings').first().json.aiCommentary)) return [{ json: { route: 'stop', status: 403, body: { ok: false, error: 'Commentary is not available for this account.' } } }];
return [{ json: { route: request.action, role, email: session.email, basis: request.basis, categoryId: request.categoryId, refresh: request.refresh && role === 'manager' } }];
