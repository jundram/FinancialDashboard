// Compares the hash of the submitted code with the newest unused code. Five attempts per code.
const MAX_ATTEMPTS = 5;
const request = $('Read request').first().json;
const hash = $('Hash submitted code').first().json.hash;
const row = $input.all().map((i) => i.json).filter((r) => r.id != null && !r.used).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
const reject = (error, extra = {}) => [{ json: { found: Boolean(row), ok: false, rowId: row ? row.id : 0, attempts: 0, used: false, status: 400, body: { ok: false, error }, ...extra } }];
if (!row || request.code.length !== 6) return reject('That code is not valid. Check the latest email or request a new code.', { found: false });
const attempts = Number(row.attempts || 0) + 1;
if (Number(row.expiresAt) < request.now) return reject('That code has expired. Please request a new one.', { attempts, used: true });
if (attempts > MAX_ATTEMPTS) return reject('Too many attempts. Please request a new code.', { attempts, used: true });
if (hash !== row.secretHash) return reject('That code is not correct.', { attempts, used: attempts === MAX_ATTEMPTS });
return [{ json: { found: true, ok: true, rowId: row.id, attempts, used: true, email: request.email, role: row.role } }];
