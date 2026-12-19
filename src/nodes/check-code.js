// Compares the hash of the submitted code with the newest unused code. Five attempts per code.
// "Record attempt" saves only if nobody else used the same attempt number first, so guesses sent together cannot share one.
const MAX_ATTEMPTS = 5; const MAX_RECENT = 15; const WINDOW_MINUTES = 15;
const request = $('Read request').first().json;
const hash = $('Hash submitted code').first().json.hash;
const rows = $input.all().map((i) => i.json).filter((r) => r.id != null);
const row = rows.filter((r) => !r.used).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
const recent = rows.filter((r) => new Date(r.createdAt).getTime() > request.now - WINDOW_MINUTES * 60000).reduce((sum, r) => sum + Number(r.attempts || 0), 0);
const before = row ? Number(row.attempts || 0) : 0;
const attempts = before + 1;
const reject = (error, extra = {}) => [{ json: { found: Boolean(row), ok: false, rowId: row ? row.id : 0, before, attempts, used: false, status: 400, body: { ok: false, error }, ...extra } }];
if (!row || request.code.length !== 6) return reject('That code is not valid. Check the latest email or request a new code.', { found: false });
if (recent >= MAX_RECENT) return reject('Too many attempts. Please wait 15 minutes and request a new code.', { found: false });
if (Number(row.expiresAt) < request.now) return reject('That code has expired. Please request a new one.', { used: true });
if (attempts > MAX_ATTEMPTS) return reject('Too many attempts. Please request a new code.', { used: true });
if (hash !== row.secretHash) return reject('That code is not correct.', { used: attempts === MAX_ATTEMPTS });
return [{ json: { found: true, ok: true, rowId: row.id, before, attempts, used: true, email: request.email, role: row.role } }];
