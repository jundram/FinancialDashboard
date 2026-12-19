// Imports the three workflows into an empty n8n and exercises them end to end.
// Usage: npm install --no-save n8n@2.50.16 && npm run test:e2e   (or set N8N_DIR to a folder that has n8n installed)
// Only three things differ from the published live workflow: the Xero address, the Settings values and the credentials.
// The setup workflow starts from a webhook here instead of a click, because the n8n command line cannot use data tables.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { root } from '../../scripts/run-node.mjs';
import { createRequire } from 'node:module';
import { startMail, startXero } from './stand-ins.mjs';
const Calc = createRequire(import.meta.url)('../../src/dashboard/calculations.cjs');

const PORT = 5690; const XERO = 5691; const MAIL = 5692; const base = `http://localhost:${PORT}/webhook/`;
const bin = join(process.env.N8N_DIR || root, 'node_modules/n8n/bin/n8n');
const home = mkdtempSync(join(tmpdir(), 'fpd-'));
const env = { ...process.env, N8N_USER_FOLDER: home, N8N_PORT: String(PORT), N8N_LISTEN_ADDRESS: '127.0.0.1', N8N_RUNNERS_BROKER_PORT: '5693', N8N_ENCRYPTION_KEY: 'local-test-only', N8N_DIAGNOSTICS_ENABLED: 'false', N8N_VERSION_NOTIFICATIONS_ENABLED: 'false', N8N_TEMPLATES_ENABLED: 'false', N8N_PERSONALIZATION_ENABLED: 'false' };
const cli = (...args) => { const r = spawnSync(process.execPath, [bin, ...args], { env, encoding: 'utf8' }); if (r.status !== 0) throw new Error(`n8n ${args.join(' ')}\n${r.stdout}\n${r.stderr}`); return r.stdout; };
const pass = (text) => console.log('ok  ' + text);
const post = async (path, body) => { const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
const until = async (check, what, seconds = 60) => { for (let i = 0; i < seconds * 4; i++) { const v = await check(); if (v) return v; await new Promise((r) => setTimeout(r, 250)); } throw new Error('Timed out waiting for ' + what); };

const load = (file, id) => ({ id, ...JSON.parse(readFileSync(`${root}workflow/${file}.json`, 'utf8')) });
const live = load('financial-performance-dashboard', 'fpdLive'); const demo = load('demo-workflow', 'fpdDemo'); const setup = load('setup-data-tables', 'fpdSetup');
const credentials = {
  oAuth2Api: { id: 'credXero', name: 'Xero OAuth 2.0', type: 'oAuth2Api', data: { grantType: 'authorizationCode', authUrl: 'http://localhost/a', accessTokenUrl: `http://127.0.0.1:${XERO}/token`, clientId: 'test', clientSecret: 'test', scope: '', authentication: 'header', oauthTokenData: { access_token: 'expired-token', refresh_token: 'test-refresh-token', token_type: 'Bearer' } } },
  crypto: { id: 'credCrypto', name: 'Dashboard signing secret', type: 'crypto', data: { hmacSecret: 'local-test-secret' } },
  smtp: { id: 'credMail', name: 'SMTP account', type: 'smtp', data: { host: '127.0.0.1', port: MAIL, secure: false, disableStartTls: true, user: '', password: '' } },
};
for (const node of live.nodes) {
  for (const type of Object.keys(node.credentials || {})) if (credentials[type]) node.credentials[type].id = credentials[type].id; else delete node.credentials[type];
  if (node.parameters.url) node.parameters.url = node.parameters.url.replace('https://api.xero.com', `http://127.0.0.1:${XERO}`);
  if (node.name === 'Settings') node.parameters.assignments.assignments.find((a) => a.name === 'xeroTenantId').value = 'test-tenant';
}
const untouched = load('financial-performance-dashboard', 'fpdUntouched');
// SAVE_EXECUTIONS=1 keeps run history, for looking at executions in the editor. The published workflows do not keep it.
if (process.env.SAVE_EXECUTIONS) for (const w of [live, demo]) w.settings.saveDataSuccessExecution = 'all';
const start = setup.nodes.find((n) => n.name === 'Run setup');
Object.assign(start, { type: 'n8n-nodes-base.webhook', typeVersion: 2.1, webhookId: 'e2e-setup', parameters: { httpMethod: 'POST', path: 'e2e-setup', responseMode: 'lastNode', options: {} } });
const file = (name, content) => { const path = join(home, name); writeFileSync(path, JSON.stringify(content)); return path; };

const xero = await startXero(XERO); const mail = await startMail(MAIL); let server;
try {
  cli('import:credentials', '--input=' + file('credentials.json', Object.values(credentials)));
  for (const w of [setup, demo, live, untouched]) cli('import:workflow', '--input=' + file(w.id + '.json', w));
  pass('E01 all three workflows, and the unmodified live file, import into an empty n8n');
  for (const w of [setup, demo, live]) cli('publish:workflow', '--id=' + w.id);
  server = spawn(process.execPath, [bin, 'start'], { env }); let log = '';
  server.stdout.on('data', (d) => { log += d; }); server.stderr.on('data', (d) => { log += d; });
  if (process.env.SHOW_LOG) process.on('exit', () => console.log(log));
  // While it starts, n8n answers every address with 200 and a waiting text, so look for the real page.
  const served = (path) => fetch(base + path).then(async (r) => r.ok && /Financial Performance Dashboard/.test(await r.text()), () => false);
  await until(() => served('finance-dashboard-demo'), 'n8n to start', 120);

  // n8n opens the addresses of the three workflows one after the other.
  await until(() => served('finance-dashboard'), 'the live workflow', 120);
  const prepared = await until(async () => { const r = await post('e2e-setup', {}); return r.status !== 404 && r; }, 'the setup workflow', 120);
  assert.equal(prepared.body.email, 'manager@example.com', JSON.stringify(prepared)); pass('E02 the setup workflow creates the tables and the first manager');
  const html = await (await fetch(base + 'finance-dashboard-demo')).text(); assert.match(html, /Financial Performance Dashboard/);
  const d = await post('finance-dashboard-demo-api', { action: 'data', basis: 'cash' });
  assert.equal(d.body.data.meta.basis, 'cash'); assert.equal(d.body.data.meta.source, 'synthetic'); pass('E03 the demo runs without credentials');

  const api = (body) => post('finance-dashboard-api', body); const email = 'manager@example.com';
  assert.match(await (await fetch(base + 'finance-dashboard')).text(), /"mode":"live"/);
  assert.equal((await api({ action: 'data' })).status, 401); assert.equal((await api({ action: 'data', token: 'a'.repeat(64) })).status, 401);
  assert.equal((await api({ action: 'nonsense' })).status, 400); assert.equal(xero.state.calls.length, 0); pass('E04 no data without signing in, and Xero is not called');

  const stranger = await api({ action: 'request', email: 'stranger@example.com' }); const known = await api({ action: 'request', email });
  assert.deepEqual(stranger.body, known.body); await until(() => mail.messages.length, 'the email'); await new Promise((r) => setTimeout(r, 1000));
  assert.equal(mail.messages.length, 1); pass('E05 only the registered address receives a code, and both get the same reply');
  const code = /code is (\d{6})/.exec(mail.messages[0])[1];
  assert.equal((await api({ action: 'verify', email, code: code === '000000' ? '111111' : '000000' })).status, 400);
  // The right code, sent ten times at the same moment, must sign in exactly once.
  const signIns = (await Promise.all(Array.from({ length: 10 }, () => api({ action: 'verify', email, code })))).filter((r) => r.status === 200);
  assert.equal(signIns.length, 1); const [signed] = signIns; const token = signed.body.token; assert.match(token, /^[0-9a-f]{64}$/);
  assert.equal((await api({ action: 'verify', email, code })).status, 400); pass('E06 wrong code refused, right code signs in, and only once even when sent ten times together');

  const first = await api({ action: 'data', token }); assert.equal(first.status, 200, JSON.stringify(first.body));
  const data = first.body.data; assert.deepEqual(data.warnings, []); assert.equal(data.checks.length, 24);
  assert.ok(data.checks.every((c) => Math.abs(c.netDifference) < 0.05 && Math.abs(c.grossDifference) < 0.05));
  assert.deepEqual(Calc.checks(data).map((c) => c.status), Array(5).fill('agrees'));
  assert.equal(data.meta.organisation, 'Demo Finance Company'); assert.equal(first.body.role, 'manager'); assert.ok(data.receivables.total > 0 && data.payables.total > 0 && data.cash.months.length === 12);
  assert.equal(xero.state.refreshed, 1); const used = xero.state.calls.length; assert.ok(used < 60, String(used)); assert.ok(xero.state.mostAtOnce <= 5); assert.ok(xero.state.calls.every((c) => c.method === 'GET'));
  pass(`E07 full extraction: ${used} Xero calls, at most ${xero.state.mostAtOnce} at once, all read-only, all five checks agree, and an expired access token is renewed once`);
  await api({ action: 'data', token }); const soon = await api({ action: 'data', token, refresh: true });
  assert.equal(xero.state.calls.length, used); assert.match(soon.body.notice, /moments ago/); pass('E08 the second load uses the stored extract, and a refresh too soon does not call Xero');
  assert.equal((await api({ action: 'commentary', token })).status, 403); pass('E09 commentary is refused while it is switched off');

  const early = await api({ action: 'data', token, basis: 'cash' }); assert.equal(early.status, 503); assert.ok(early.body.retryAfter > 0 && early.body.retryAfter <= 90);
  assert.equal(xero.state.calls.length, used); pass('E12 the other basis, asked for too soon, gets a waiting time instead of calling Xero');

  // Twenty wrong guesses at the same moment. At most five may be judged.
  await api({ action: 'request', email }); await until(() => mail.messages.length === 2, 'the second email');
  const second = /code is (\d{6})/.exec(mail.messages[1])[1]; const wrong = Array.from({ length: 20 }, (_, i) => String((Number(second) + 1 + i) % 1000000).padStart(6, '0'));
  const guesses = await Promise.all(wrong.map((guess) => api({ action: 'verify', email, code: guess })));
  assert.ok(guesses.every((g) => g.status === 400), JSON.stringify(guesses.map((g) => g.status))); const judged = guesses.filter((g) => /not correct/.test(g.body.error)).length; assert.ok(judged >= 1 && judged <= 5, String(judged));
  pass(`E13 of 20 guesses sent together, ${judged} judged (limit 5)`);

  if (process.argv.includes('--slow')) {
    await new Promise((r) => setTimeout(r, 1000 * early.body.retryAfter + 1000));
    xero.state.manyInvoices = true;
    const cash = await api({ action: 'data', token, basis: 'cash' }); assert.equal(cash.status, 200, JSON.stringify(cash.body)); assert.equal(cash.body.data.meta.basis, 'cash'); pass('E14 after that waiting time, the other basis loads');
    xero.state.manyInvoices = false; const { receivables, warnings } = cash.body.data; const pages = xero.state.calls.filter((c) => c.path === 'Invoices' && /ACCREC/.test(c.query.where)).slice(1).map((c) => c.query.page);
    assert.deepEqual(pages, ['1', '2', '3']); assert.equal(receivables.documents, 2350); assert.equal(receivables.total, 23735); assert.equal(receivables.difference, 0); assert.deepEqual(warnings, []); pass('E16 2,350 open invoices are read from three pages and agree with the Balance Sheet');
    await new Promise((r) => setTimeout(r, 91000)); const before = xero.state.calls.length; xero.state.failReport = true;
    const failed = await api({ action: 'data', token, refresh: true });
    assert.equal(failed.status, 200); assert.match(failed.body.notice, /previous figures/); assert.equal(failed.body.data.meta.extractedAt, data.meta.extractedAt); pass('E10 when Xero answers 429, the previous figures are shown with a notice');
    const after = xero.state.calls.slice(before).map((c) => c.path); assert.equal(after.filter((p) => !/ProfitAndLoss|Organisation|TrackingCategories/.test(p)).length, 0); assert.equal(after.length, 26);
    xero.state.failReport = false; await new Promise((r) => setTimeout(r, 91000)); await api({ action: 'data', token, refresh: true });
    assert.equal(xero.state.calls.length, before + 26); pass('E15 the remaining calls are skipped, and Xero is left alone until its Retry-After has passed');
  }
  const setUser = (change) => { const db = new DatabaseSync(join(home, '.n8n/database.sqlite'), { timeout: 10000 }); try { const { id } = db.prepare("SELECT id FROM data_table WHERE name = 'fpd_users'").get(); assert.equal(db.prepare(`UPDATE data_table_user_${id} SET ${change} WHERE email = ?`).run(email).changes, 1); } finally { db.close(); } };
  setUser("role = 'viewer'"); assert.equal((await api({ action: 'data', token })).body.role, 'viewer');
  setUser('active = 0'); assert.equal((await api({ action: 'data', token })).status, 401);
  setUser("role = 'manager', active = 1"); assert.equal((await api({ action: 'data', token })).body.role, 'manager'); pass('E17 a changed role and a deactivated user take effect on the next request of an open session');
  mail.close(); await api({ action: 'request', email });
  const audit = () => { const db = new DatabaseSync(join(home, '.n8n/database.sqlite'), { readOnly: true }); try { const { id } = db.prepare("SELECT id FROM data_table WHERE name = 'fpd_audit'").get(); return db.prepare(`SELECT action, detail FROM data_table_user_${id}`).all(); } finally { db.close(); } };
  const rows = await until(() => { const r = audit(); return r.some((x) => x.action === 'failure') && r; }, 'the failure to be logged', 30);
  assert.ok(['sign-in', 'xero-extract', 'failure'].every((a) => rows.some((r) => r.action === a))); assert.match(rows.find((r) => r.action === 'failure').detail, /^Email the code/); pass('E11 sign-ins, extractions and a failed email are written to the audit table');
  if (process.argv.includes('--keep')) { console.log(`Running at ${base}finance-dashboard-demo  (Ctrl+C to stop)`); await new Promise(() => {}); }
  console.log('All end-to-end checks passed.');
} finally { if (server) server.kill(); xero.close(); mail.close(); }
process.exit(0);
