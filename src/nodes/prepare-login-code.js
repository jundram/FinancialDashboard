// Sends a code only to active users, and never reveals whether an address is registered.
const CODE_MINUTES = 10; const MAX_CODES = 3; const WINDOW_MINUTES = 15;
const request = $('Read request').first().json;
const user = $('Find user').all().map((i) => i.json).find((u) => u.id != null && String(u.email || '').toLowerCase() === request.email && u.active !== false);
const recent = $('Recent codes').all().map((i) => i.json).filter((r) => r.id != null && new Date(r.createdAt).getTime() > request.now - WINDOW_MINUTES * 60000);
// Crypto node output (secure random hex) reduced to six digits.
const code = String(parseInt($input.first().json.random.slice(0, 12), 16) % 1000000).padStart(6, '0');
return [{ json: {
  send: Boolean(user) && recent.length < MAX_CODES,
  email: request.email, code, toHash: request.email + ':' + code,
  role: user && user.role === 'manager' ? 'manager' : 'viewer',
  expiresAt: request.now + CODE_MINUTES * 60000,
  message: 'If this address has access, a 6-digit code has been emailed. It expires in ' + CODE_MINUTES + ' minutes.',
} }];
