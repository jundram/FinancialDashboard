import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runNode } from '../scripts/run-node.mjs';
const now = Date.now();
const request = (body) => runNode('read-request', { items: [{ body }] })[0];
const codeRow = (extra) => ({ id: 1, kind: 'code', secretHash: 'good', role: 'viewer', attempts: 0, used: false, expiresAt: now + 1000, createdAt: new Date(now).toISOString(), ...extra });
const check = (row, hash = 'good') => runNode('check-code', { items: [row], nodes: { 'Read request': [{ code: '123456', email: 'a@example.com', now }], 'Hash submitted code': [{ hash }] } })[0];
const prepare = (user, recent = [{}]) => runNode('prepare-login-code', { items: [{ random: 'abcdef0123456789abcdef0123456789' }], nodes: { 'Read request': [{ email: 'a@example.com', now }], 'Find user': [user], 'Recent codes': recent } })[0];
const session = (row, req = {}, settings = {}, user = { id: 1, email: 'a@example.com', active: true, role: row.role }) => runNode('check-session', { items: [user], nodes: { 'Find session': [{ email: 'a@example.com', ...row }], 'Read request': [{ now, action: 'data', basis: 'accrual', categoryId: '', refresh: true, ...req }], Settings: [settings] } })[0];

test('T10 unknown actions and malformed values are rejected', () => {
  assert.equal(request({ action: 'drop' }).route, 'invalid');
  const r = request({ action: 'data', token: "x' OR 1=1", categoryId: '../..', basis: 'other' });
  assert.deepEqual([r.token, r.categoryId, r.basis], ['none', '', 'accrual']);
});
test('T11 codes go to active users only, with the same reply for everyone', () => {
  const known = prepare({ id: 1, email: 'A@example.com', active: true, role: 'manager' }); const unknown = prepare({});
  assert.equal(known.send, true); assert.match(known.code, /^\d{6}$/); assert.equal(unknown.send, false);
  assert.equal(known.message, unknown.message);
  assert.equal(prepare({ id: 1, email: 'a@example.com', active: false }).send, false);
});
test('T12 at most three codes in 15 minutes', () => {
  const recent = [1, 2, 3].map((id) => ({ id, createdAt: new Date(now - 60000).toISOString() }));
  assert.equal(prepare({ id: 1, email: 'a@example.com' }, recent).send, false);
});
test('T13 wrong, expired, used and over-tried codes are refused', () => {
  assert.equal(check(codeRow()).ok, true);
  assert.equal(check(codeRow(), 'bad').ok, false);
  assert.equal(check(codeRow({ expiresAt: now - 1 })).ok, false);
  assert.equal(check(codeRow({ used: true })).ok, false);
  assert.equal(check(codeRow({ attempts: 5 })).ok, false);
  assert.equal(check(codeRow({ attempts: 4 }), 'bad').used, true);
  // The attempt is saved only while the row still holds the number that was read, so it must be passed on.
  const second = check(codeRow({ attempts: 1 }), 'bad'); assert.deepEqual([second.before, second.attempts], [1, 2]);
  // Several codes do not give more than 15 guesses in 15 minutes.
  const rows = [codeRow({ id: 4 }), ...[1, 2, 3].map((id) => codeRow({ id, attempts: 5, used: true }))];
  const many = runNode('check-code', { items: rows, nodes: { 'Read request': [{ code: '123456', email: 'a@example.com', now }], 'Hash submitted code': [{ hash: 'good' }] } })[0];
  assert.equal(many.ok, false); assert.match(many.body.error, /Too many attempts/);
});
test('T14 sessions expire, and viewers can neither refresh nor ask for commentary', () => {
  const live = { id: 1, expiresAt: now + 1000, role: 'viewer' };
  assert.equal(session({}).status, 401); assert.equal(session({ ...live, expiresAt: now - 1 }).status, 401);
  assert.equal(session(live).refresh, false); assert.equal(session({ ...live, role: 'manager' }).refresh, true);
  assert.equal(session(live, { action: 'commentary' }, { aiCommentary: true }).status, 403);
  assert.equal(session({ ...live, role: 'manager' }, { action: 'commentary' }, { aiCommentary: false }).status, 403);
});
test('T15 cache: fresh data is reused, refreshes are spaced, and a failed refresh keeps the old figures', () => {
  const old = { meta: { extractedAt: new Date().toISOString(), basis: 'accrual', category: null }, marker: 'old' };
  const run = (staticData, refresh) => runNode('check-cache', { items: [{ basis: 'accrual', categoryId: '', refresh }], nodes: { Settings: [{ cacheHours: 4 }] }, staticData })[0];
  assert.equal(run({}, false).extract, true);
  assert.equal(run({ extracts: { 'accrual:default': old } }, false).extract, false);
  assert.equal(run({ extracts: { 'accrual:default': old } }, true).extract, true);
  assert.equal(run({ extracts: { 'accrual:default': old }, lastExtract: Date.now() }, true).extract, false);
  const staticData = { extracts: { 'accrual:default': old } };
  const failed = { complete: false, dataset: { meta: { ...old.meta }, warnings: ['429'] } };
  runNode('store-extract', { items: [failed], nodes: { 'Check cache': [{ key: 'accrual:default', basis: 'accrual' }] }, staticData });
  const [reply] = runNode('serve-data', { nodes: { 'Check cache': [{ key: 'accrual:default', role: 'viewer', wait: 0 }], Settings: [{}], 'Store extract': [failed] }, staticData });
  assert.equal(reply.body.data.marker, 'old'); assert.match(reply.body.notice, /previous figures/);
});
test('T16 the extraction plan covers 24 complete months and uses the chosen category', () => {
  const plan = (cats, categoryId = '', basis = 'cash') => runNode('plan-extraction', { items: [{ statusCode: 200, body: { TrackingCategories: cats } }], nodes: { 'Check cache': [{ categoryId, basis }], Settings: [{ timezone: 'Australia/Sydney' }] } });
  const two = [{ TrackingCategoryID: 'a', Status: 'ACTIVE' }, { TrackingCategoryID: 'b', Status: 'ACTIVE' }];
  assert.equal(plan(two).length, 24); assert.equal(plan(two, 'b')[0].query.trackingCategoryID, 'b'); assert.equal(plan(two, 'gone')[0].categoryId, 'a');
  assert.equal(plan(two)[0].query.paymentsOnly, 'true'); assert.equal('trackingCategoryID' in plan([])[0].query, false);
  assert.ok(plan(two)[23].to < plan(two)[0].today);
});
test('T19 figures that are not ready come with a waiting time, and a long pause asked for by Xero is respected', () => {
  const cache = (staticData, request = {}) => runNode('check-cache', { items: [{ basis: 'cash', categoryId: '', refresh: false, ...request }], nodes: { Settings: [{ cacheHours: 4 }] }, staticData })[0];
  const serve = (staticData, session, extra = {}) => runNode('serve-data', { nodes: { 'Check cache': [session], Settings: [{}], ...extra }, staticData })[0];
  const recent = { lastExtract: Date.now() - 20000, extracts: {} };
  const asked = cache(recent); assert.equal(asked.extract, false);
  const reply = serve(recent, asked); assert.equal(reply.status, 503); assert.ok(reply.body.retryAfter > 60 && reply.body.retryAfter <= 70, String(reply.body.retryAfter));
  const paused = { pausedUntil: Date.now() + 600000, lastExtract: Date.now() - 300000, extracts: {} };
  assert.equal(cache(paused).extract, false); assert.ok(cache(paused).wait > 590); assert.equal(cache({ ...paused, pausedUntil: Date.now() - 1 }).extract, true);
  const partial = { extracts: { 'cash:default': { meta: { extractedAt: new Date().toISOString(), partial: true } } } };
  assert.equal(cache(partial).extract, true);
});
test('T20 a 429 stops the extraction, and its Retry-After is stored', () => {
  const limited = { statusCode: 429, headers: { 'retry-after': '240' }, body: {} };
  const [stop] = runNode('stop-rate-limited', { nodes: { 'Xero: organisation': [{ statusCode: 200, body: {} }], 'Xero: tracking categories': [limited] } });
  assert.equal(stop.complete, false); assert.equal(stop.retryAfter, 240);
  const staticData = { extracts: { 'cash:default': 'old' } };
  runNode('store-extract', { items: [stop], nodes: { 'Check cache': [{ key: 'cash:default', basis: 'cash' }] }, staticData });
  assert.ok(staticData.pausedUntil > Date.now() + 230000); assert.equal(staticData.extracts['cash:default'], 'old');
});
test('T21 a temporary failure in a smaller report is kept as partial, and permanent ones are only reported', () => {
  const ok = (body = {}) => ({ statusCode: 200, body });
  const collect = (summary) => runNode('collect-responses', { nodes: { 'Plan extraction': [{ key: '2026-01', basis: 'cash', categoryId: '' }], 'Plan bank periods': [{ key: '2026-01' }], 'Xero: bank summary': [summary],
    ...Object.fromEntries(['organisation', 'tracking categories', 'chart of accounts', 'profit and loss', 'balance sheet', 'bank transfers', 'open invoices', 'open bills'].map((n) => ['Xero: ' + n, [ok({ from: n })]])) } })[0];
  const down = collect({ statusCode: 503, body: {} }); assert.equal(down.temporary, 1); assert.match(down.responses.bankSummary[0].error, /503/);
  assert.equal(down.responses.organisation.from, 'organisation');
  assert.equal(collect({ statusCode: 403, body: { Detail: 'No scope' } }).temporary, 0); assert.equal(collect(ok()).temporary, 0); assert.equal(collect({ error: 'connection lost' }).temporary, 1);
});
test('T26 the current role counts, and a deactivated or removed user is signed out at once', () => {
  const manager = { id: 1, expiresAt: now + 1000, role: 'manager' }; const user = { id: 1, email: 'A@example.com', active: true };
  assert.equal(session(manager, {}, {}, { ...user, role: 'viewer' }).refresh, false);
  assert.equal(session({ ...manager, role: 'viewer' }, {}, {}, { ...user, role: 'manager' }).refresh, true);
  assert.equal(session(manager, {}, {}, { ...user, role: 'manager', active: false }).status, 401);
  assert.equal(session(manager, {}, {}, {}).status, 401);
  assert.equal(session(manager, {}, {}, { ...user, email: 'b@example.com', role: 'manager' }).status, 401);
});
