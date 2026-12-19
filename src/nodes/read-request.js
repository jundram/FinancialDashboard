// Cleans every API call before anything else uses it. Unknown actions are rejected.
const settings = $input.first().json;
const body = (settings.body && typeof settings.body === 'object') ? settings.body : {};
const action = String(body.action || '');
const token = String(body.token || '');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
return [{ json: {
  action,
  route: ['request', 'verify'].includes(action) ? action : ['data', 'commentary'].includes(action) ? 'session' : 'invalid',
  email: String(body.email || '').trim().toLowerCase().slice(0, 200),
  code: String(body.code || '').replace(/\D/g, '').slice(0, 6),
  token: /^[0-9a-f]{64}$/.test(token) ? token : 'none',
  basis: body.basis === 'cash' ? 'cash' : 'accrual',
  categoryId: uuid.test(String(body.categoryId || '')) ? String(body.categoryId) : '',
  refresh: body.refresh === true,
  now: Date.now(),
} }];
