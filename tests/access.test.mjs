import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runNode } from '../scripts/run-node.mjs';
const now = Date.now();
const request = (body) => runNode('read-request', { items: [{ body }] })[0];
const codeRow = (extra) => ({ id: 1, kind: 'code', secretHash: 'good', role: 'viewer', attempts: 0, used: false, expiresAt: now + 1000, createdAt: new Date(now).toISOString(), ...extra });
const check = (row, hash = 'good') => runNode('check-code', { items: [row], nodes: { 'Read request': [{ code: '123456', email: 'a@example.com', now }], 'Hash submitted code': [{ hash }] } })[0];
const prepare = (user, recent = [{}]) => runNode('prepare-login-code', { items: [{ random: 'abcdef0123456789abcdef0123456789' }], nodes: { 'Read request': [{ email: 'a@example.com', now }], 'Find user': [user], 'Recent codes': recent } })[0];
const session = (row, req = {}, settings = {}) => runNode('check-session', { items: [row], nodes: { 'Read request': [{ now, action: 'data', basis: 'accrual', categoryId: '', refresh: true, ...req }], Settings: [settings] } })[0];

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
  const plan = (cats, categoryId = '', basis = 'cash') => runNode('plan-extraction', { items: [{ TrackingCategories: cats }], nodes: { 'Check cache': [{ categoryId, basis }], Settings: [{ timezone: 'Australia/Sydney' }] } });
  const two = [{ TrackingCategoryID: 'a', Status: 'ACTIVE' }, { TrackingCategoryID: 'b', Status: 'ACTIVE' }];
  assert.equal(plan(two).length, 24); assert.equal(plan(two, 'b')[0].query.trackingCategoryID, 'b'); assert.equal(plan(two, 'gone')[0].categoryId, 'a');
  assert.equal(plan(two)[0].query.paymentsOnly, 'true'); assert.equal('trackingCategoryID' in plan([])[0].query, false);
  assert.ok(plan(two)[23].to < plan(two)[0].today);
});
