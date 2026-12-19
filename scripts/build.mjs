// Builds the importable n8n workflows and the standalone demo page from src/.
// The exported JSON is generated, so the code people review in src/ is exactly the code n8n runs.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { nodeSource, root, runNode } from './run-node.mjs';

const CHART_SRI = 'sha384-NrKB+u6Ts6AtkIhwPixiKTzgSKNblyhlk0Sohlgar9UHUBzai/sgnNNWWd291xqt';
const read = (path) => readFileSync(root + path, 'utf8');
const page = (config) => read('src/dashboard/index.html')
  .replace('__CHART_SRI__', () => CHART_SRI)
  .replace('/*__CALCULATIONS__*/', () => read('src/dashboard/calculations.cjs'))
  .replace('/*__CONFIG__*/{}', () => JSON.stringify(config).replace(/</g, '\\u003c'));

// ---- Small helpers for describing nodes ----
// Stable IDs, so rebuilding without a change gives an identical file.
const stableId = (text) => createHash('sha256').update(text).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*/, '$1-$2-4$3-8$4-$5').replace(/-4(.)(...)-8(.)(...)-/, '-4$2-8$4-');
function workflow(name, settings = {}) {
  const nodes = []; const connections = {};
  const add = (nodeName, type, typeVersion, position, parameters, extra = {}) => {
    nodes.push({ parameters, id: stableId(name + nodeName), name: nodeName, type, typeVersion, position, ...extra });
    return nodeName;
  };
  const link = (from, to, output = 0) => {
    const main = (connections[from] = connections[from] || { main: [] }).main;
    while (main.length <= output) main.push([]);
    main[output].push({ node: to, type: 'main', index: 0 });
  };
  const chain = (...names) => names.slice(1).forEach((to, i) => link(names[i], to));
  const result = () => ({ name, nodes, connections, pinData: {}, settings: { executionOrder: 'v1', saveDataSuccessExecution: 'none', saveManualExecutions: false, ...settings }, active: false, meta: { templateCredsSetupCompleted: false }, tags: [] });
  const code = (nodeName, position, file, extra) => add(nodeName, 'n8n-nodes-base.code', 2, position, { jsCode: typeof file === 'string' ? nodeSource(file) : file.js }, extra);
  const webhook = (nodeName, position, httpMethod, path) => add(nodeName, 'n8n-nodes-base.webhook', 2.1, position, { httpMethod, path, responseMode: 'responseNode', options: {} }, { webhookId: stableId('hook' + name + path) });
  const respond = (nodeName, position, body, status) => add(nodeName, 'n8n-nodes-base.respondToWebhook', 1.5, position, { respondWith: 'json', responseBody: `={{ JSON.stringify(${body}) }}`, options: { responseCode: `={{ ${status} }}`, responseHeaders: { entries: [{ name: 'Cache-Control', value: 'no-store' }] } } });
  const servePage = (nodeName, position) => add(nodeName, 'n8n-nodes-base.respondToWebhook', 1.5, position, { respondWith: 'text', responseBody: '={{ $json.html }}', options: { responseHeaders: { entries: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }, { name: 'Cache-Control', value: 'no-store' }, { name: 'X-Robots-Tag', value: 'noindex, nofollow' }] } } });
  const condition = (leftValue, operator, rightValue = '') => ({ options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 }, conditions: [{ id: stableId(name + leftValue + rightValue), leftValue, rightValue, operator }], combinator: 'and' });
  const when = (nodeName, position, expression) => add(nodeName, 'n8n-nodes-base.if', 2.2, position, { conditions: condition(`={{ ${expression} }}`, { type: 'boolean', operation: 'true', singleValue: true }), options: {} });
  const route = (nodeName, position, values) => add(nodeName, 'n8n-nodes-base.switch', 3.2, position, { rules: { values: values.map((v) => ({ conditions: condition('={{ $json.route }}', { type: 'string', operation: 'equals' }, v), renameOutput: true, outputKey: v })) }, options: { fallbackOutput: 'extra' } });
  const note = (title, text, position, width, height, color) => add('Note: ' + title, 'n8n-nodes-base.stickyNote', 1, position, { content: `## ${title}\n${text}`, width, height, color });
  const node = (nodeName) => nodes.find((n) => n.name === nodeName);
  return { add, node, link, chain, result, code, webhook, respond, servePage, when, route, note };
}
const pageCode = (config) => ({ js: `// Generated from src/dashboard by scripts/build.mjs. The page holds no financial data.\nreturn [{ json: { html: ${JSON.stringify(page(config))} } }];\n` });

// ---- Data tables, referenced by name so the import works in any n8n ----
const TABLES = {
  fpd_users: { email: 'string', name: 'string', role: 'string', active: 'boolean' },
  fpd_auth: { kind: 'string', email: 'string', secretHash: 'string', role: 'string', expiresAt: 'number', attempts: 'number', used: 'boolean' },
  fpd_audit: { email: 'string', action: 'string', detail: 'string' },
};
const tableRef = (value) => ({ __rl: true, mode: 'name', value });
const where = (filters) => ({ conditions: Object.entries(filters).map(([keyName, keyValue]) => ({ keyName, condition: 'eq', keyValue })) });
const columns = (table, value) => ({ mappingMode: 'defineBelow', value, matchingColumns: [], schema: Object.keys(value).map((id) => ({ id, displayName: id, required: false, defaultMatch: false, display: true, type: TABLES[table][id], canBeUsedToMatch: true })) });
const tableNodes = (w) => ({
  find: (name, position, table, filters) => w.add(name, 'n8n-nodes-base.dataTable', 1.1, position, { resource: 'row', operation: 'get', dataTableId: tableRef(table), matchType: 'allConditions', filters: where(filters), returnAll: true }, { alwaysOutputData: true }),
  insert: (name, position, table, value) => w.add(name, 'n8n-nodes-base.dataTable', 1.1, position, { resource: 'row', operation: 'insert', dataTableId: tableRef(table), columns: columns(table, value), options: {} }),
  update: (name, position, table, filters, value) => w.add(name, 'n8n-nodes-base.dataTable', 1.1, position, { resource: 'row', operation: 'update', dataTableId: tableRef(table), matchType: 'allConditions', filters: where(filters), columns: columns(table, value), options: {} }),
});

// ---- 1. Live workflow ----
function liveWorkflow() {
  const w = workflow('Financial Performance Dashboard', { executionTimeout: 600 });
  const t = tableNodes(w);
  const credential = (type, name) => ({ credentials: { [type]: { id: '', name } } });
  const from = (node, field) => `={{ $('${node}').first().json.${field} }}`;

  w.note('1. Dashboard page', 'Serves the page. It holds no figures: they load only after sign-in.', [-60, -200], 760, 300, 4);
  w.webhook('Open dashboard', [0, 0], 'GET', 'finance-dashboard');
  w.code('Build page', [240, 0], pageCode({ mode: 'live', api: 'finance-dashboard-api' }));
  w.servePage('Serve page', [480, 0]);
  w.chain('Open dashboard', 'Build page', 'Serve page');

  w.note('2. API entry and settings', 'Edit the **Settings** node after importing. Secrets never go here: they belong in n8n credentials.', [-60, 180], 960, 540, 3);
  w.webhook('Dashboard API', [0, 340], 'POST', 'finance-dashboard-api');
  const setting = (name, type, value) => ({ id: stableId('setting' + name), name, type, value });
  w.add('Settings', 'n8n-nodes-base.set', 3.4, [240, 340], { assignments: { assignments: [
    setting('xeroTenantId', 'string', 'YOUR_XERO_TENANT_ID'), setting('timezone', 'string', 'Australia/Sydney'), setting('cacheHours', 'number', 4),
    setting('emailFrom', 'string', 'Finance Dashboard <no-reply@example.com>'), setting('aiCommentary', 'boolean', false),
  ] }, includeOtherFields: true, options: {} });
  w.code('Read request', [480, 340], 'read-request');
  w.route('Route by action', [720, 340], ['request', 'verify', 'session']);
  w.respond('Respond: unknown action', [720, 560], '{ ok: false, error: "Unknown action." }', 400);
  w.chain('Dashboard API', 'Settings', 'Read request', 'Route by action');
  w.link('Route by action', 'Respond: unknown action', 3);

  w.note('3. Sign-in code', 'Same reply whether or not the address is registered. Codes are stored as keyed hashes (HMAC-SHA256).', [940, -200], 2440, 320, 5);
  t.find('Find user', [1000, -20], 'fpd_users', { email: from('Read request', 'email') });
  t.find('Recent codes', [1220, -20], 'fpd_auth', { email: from('Read request', 'email'), kind: 'code' });
  const random = (name, position, length) => w.add(name, 'n8n-nodes-base.crypto', 2, position, { action: 'generate', dataPropertyName: 'random', encodingType: 'hex', stringLength: length }, { executeOnce: true });
  const hmac = (name, position, value) => w.add(name, 'n8n-nodes-base.crypto', 2, position, { action: 'hmac', type: 'SHA256', value, dataPropertyName: 'hash', encoding: 'hex' }, credential('crypto', 'Dashboard signing secret'));
  random('Random for code', [1440, -20], 32);
  w.code('Prepare login code', [1660, -20], 'prepare-login-code');
  hmac('Hash login code', [1880, -20], '={{ $json.toHash }}');
  w.respond('Respond: code requested', [2100, -20], '{ ok: true, message: $json.message }', 200);
  w.when('Send the code?', [2320, -20], "$('Prepare login code').first().json.send");
  t.insert('Save login code', [2540, -20], 'fpd_auth', { kind: 'code', email: from('Prepare login code', 'email'), secretHash: from('Hash login code', 'hash'), role: from('Prepare login code', 'role'), expiresAt: from('Prepare login code', 'expiresAt'), attempts: 0, used: false });
  w.add('Email the code', 'n8n-nodes-base.emailSend', 2.1, [2760, -20], { fromEmail: from('Settings', 'emailFrom'), toEmail: from('Prepare login code', 'email'), subject: 'Your dashboard sign-in code', emailFormat: 'text', text: "=Your sign-in code is {{ $('Prepare login code').first().json.code }}. It expires in 10 minutes and works once.\n\nIf you did not ask for it, you can ignore this email.", options: { appendAttribution: false } }, credential('smtp', 'SMTP account'));
  w.link('Route by action', 'Find user', 0);
  w.chain('Find user', 'Recent codes', 'Random for code', 'Prepare login code', 'Hash login code', 'Respond: code requested', 'Send the code?', 'Save login code', 'Email the code');

  w.note('4. Verify code and start session', 'Five attempts per code, counted one at a time, then it is locked. Sessions last 24 hours and only their hash is stored.', [940, 140], 2440, 420, 5);
  hmac('Hash submitted code', [1000, 320], '={{ $json.email + ":" + $json.code }}');
  t.find('Find login code', [1220, 320], 'fpd_auth', { email: from('Read request', 'email'), kind: 'code' });
  w.code('Check code', [1440, 320], 'check-code');
  w.when('Code on file?', [1660, 320], '$json.found');
  t.update('Record attempt', [1880, 260], 'fpd_auth', { id: from('Check code', 'rowId'), attempts: from('Check code', 'before'), used: false }, { attempts: from('Check code', 'attempts'), used: from('Check code', 'used') });
  // Two guesses at the same moment: only one matches the row. The other gets no row back, and learns nothing about its guess.
  Object.assign(w.node('Record attempt'), { alwaysOutputData: true });
  w.when('Code correct?', [2100, 260], "$json.id != null && $('Check code').first().json.ok");
  random('New session token', [2320, 240], 64);
  hmac('Hash session token', [2540, 240], '={{ $json.random }}');
  t.insert('Start session', [2760, 240], 'fpd_auth', { kind: 'session', email: from('Check code', 'email'), secretHash: from('Hash session token', 'hash'), role: from('Check code', 'role'), expiresAt: '={{ Date.now() + 24 * 3600000 }}', attempts: 0, used: false });
  t.insert('Audit: sign-in', [2980, 240], 'fpd_audit', { email: from('Check code', 'email'), action: 'sign-in', detail: 'Signed in with an emailed code' });
  w.respond('Respond: signed in', [3200, 240], "{ ok: true, token: $('New session token').first().json.random }", 200);
  w.respond('Respond: code rejected', [2320, 420], "$('Check code').first().json.found && $json.id == null ? { ok: false, error: 'Please try that code again.' } : $('Check code').first().json.body", 400);
  w.link('Route by action', 'Hash submitted code', 1);
  w.chain('Hash submitted code', 'Find login code', 'Check code', 'Code on file?', 'Record attempt', 'Code correct?', 'New session token', 'Hash session token', 'Start session', 'Audit: sign-in', 'Respond: signed in');
  w.link('Code on file?', 'Respond: code rejected', 1);
  w.link('Code correct?', 'Respond: code rejected', 1);

  w.note('5. Permission and cache', 'The session and the user are checked on every data call, so removing access works at once. Xero is read only when the stored extract is old or a manager asks.', [940, 580], 1560, 420, 6);
  hmac('Hash request token', [1000, 760], '={{ $json.token }}');
  t.find('Find session', [1220, 760], 'fpd_auth', { kind: 'session', secretHash: from('Hash request token', 'hash') });
  t.find('Find session user', [1440, 760], 'fpd_users', { email: "={{ $json.email || 'none' }}" });
  Object.assign(w.node('Find session user'), { executeOnce: true });
  w.code('Check session', [1660, 760], 'check-session');
  w.route('Route by permission', [1880, 760], ['data', 'commentary']);
  w.code('Check cache', [2100, 700], 'check-cache');
  w.when('Read from Xero?', [2320, 700], '$json.extract');
  w.respond('Send response', [5200, 900], '$json.body', '$json.status');
  w.link('Route by action', 'Hash request token', 2);
  w.chain('Hash request token', 'Find session', 'Find session user', 'Check session', 'Route by permission', 'Check cache', 'Read from Xero?');
  w.link('Route by permission', 'Send response', 2);

  w.note('6. Xero data retrieval (read only, OAuth 2.0)', 'Xero is the only financial data source. Three calls at a time. If Xero answers 429, the remaining calls are skipped and its Retry-After is respected. Other failed calls become a warning, not a crash.', [2540, 580], 1800, 660, 7);
  const xero = (name, position, path, options = {}) => w.add(name, 'n8n-nodes-base.httpRequest', 4.2, position, {
    url: 'https://api.xero.com/api.xro/2.0/' + path, authentication: 'genericCredentialType', genericAuthType: 'oAuth2Api',
    sendQuery: Boolean(options.query), ...(options.query ? { specifyQuery: 'json', jsonQuery: options.query } : {}),
    sendHeaders: true, headerParameters: { parameters: [{ name: 'xero-tenant-id', value: from('Settings', 'xeroTenantId') }, { name: 'Accept', value: 'application/json' }] },
    // The full response is kept, so a 429 can be recognised and its Retry-After header read.
    options: { timeout: 60000, response: { response: { fullResponse: true, neverError: true } }, ...(options.many ? { batching: { batch: { batchSize: 3, batchInterval: 1200 } } } : {}), ...(options.paged ? { pagination: { pagination: { paginationMode: 'updateAParameterInEachRequest', parameters: { parameters: [{ type: 'qs', name: 'page', value: '={{ $pageCount + 1 }}' }] }, paginationCompleteWhen: 'other', completeExpression: '={{ ($response.body.Invoices || []).length < 1000 }}', limitPagesFetched: true, maxRequests: 10 } } } : {}) },
  }, { ...credential('oAuth2Api', 'Xero OAuth 2.0'), retryOnFail: true, maxTries: 3, waitBetweenTries: 5000, onError: 'continueRegularOutput', ...(options.many ? {} : { executeOnce: true }) });
  const query = (text) => `={{ JSON.stringify(${text}) }}`;
  xero('Xero: organisation', [2600, 760], 'Organisation');
  xero('Xero: tracking categories', [2820, 760], 'TrackingCategories');
  w.code('Plan extraction', [3040, 760], 'plan-extraction');
  xero('Xero: profit and loss', [3260, 760], 'Reports/ProfitAndLoss', { query: query('$json.query'), many: true });
  xero('Xero: chart of accounts', [3480, 760], 'Accounts');
  xero('Xero: balance sheet', [3700, 760], 'Reports/BalanceSheet', { query: query("{ date: $('Plan extraction').first().json.today, standardLayout: 'true' }") });
  w.code('Plan bank periods', [2600, 1020], 'plan-bank-periods');
  xero('Xero: bank summary', [2820, 1020], 'Reports/BankSummary', { query: query('{ fromDate: $json.from, toDate: $json.to }'), many: true });
  xero('Xero: bank transfers', [3040, 1020], 'BankTransfers', { query: query("{ where: 'Date>=DateTime(' + $('Plan bank periods').first().json.from.split('-').map(Number).join(',') + ')' }") });
  const open = (type) => query(`{ where: 'Type=="${type}"', Statuses: 'AUTHORISED', summaryOnly: 'true', pageSize: 1000 }`);
  xero('Xero: open invoices', [3260, 1020], 'Invoices', { query: open('ACCREC'), paged: true });
  xero('Xero: open bills', [3480, 1020], 'Invoices', { query: open('ACCPAY'), paged: true });
  w.link('Read from Xero?', 'Xero: organisation', 0);
  w.when('Limit hit at start?', [2820, 900], "[$('Xero: organisation').first().json, $('Xero: tracking categories').first().json].some((r) => r.statusCode === 429)");
  w.when('Limit hit in reports?', [3260, 900], "$('Xero: profit and loss').all().some((i) => i.json.statusCode === 429)");
  w.code('Stop: rate limited', [4440, 900], 'stop-rate-limited', { executeOnce: true });
  w.link('Limit hit at start?', 'Stop: rate limited', 0);
  w.link('Limit hit at start?', 'Plan extraction', 1);
  w.link('Limit hit in reports?', 'Stop: rate limited', 0);
  w.link('Limit hit in reports?', 'Xero: chart of accounts', 1);
  w.link('Stop: rate limited', 'Store extract');
  w.chain('Xero: organisation', 'Xero: tracking categories', 'Limit hit at start?');
  w.chain('Plan extraction', 'Xero: profit and loss', 'Limit hit in reports?');
  w.chain('Xero: chart of accounts', 'Xero: balance sheet', 'Plan bank periods', 'Xero: bank summary', 'Xero: bank transfers', 'Xero: open invoices', 'Xero: open bills', 'Collect responses');

  w.note('7. Transform, check and serve', 'Classifies accounts by Xero type, compares profit, tracking, cash, receivables and payables with Xero\'s own figures, and stores complete extracts only.', [4380, 580], 1040, 660, 4);
  w.code('Collect responses', [4440, 1020], 'collect-responses', { executeOnce: true });
  w.code('Build dataset', [4660, 1020], 'build-dataset');
  w.code('Store extract', [4880, 1020], 'store-extract');
  t.insert('Audit: Xero extract', [5100, 1060], 'fpd_audit', { email: '={{ $json.email }}', action: 'xero-extract', detail: '={{ $json.detail }}' });
  w.code('Serve data', [4880, 740], 'serve-data');
  w.chain('Collect responses', 'Build dataset', 'Store extract', 'Audit: Xero extract', 'Serve data', 'Send response');
  w.link('Read from Xero?', 'Serve data', 1);

  w.note('8. Optional AI commentary (off by default)', 'To use it: enable the **Write commentary** node, add an Anthropic credential and set aiCommentary to true in Settings. Sends totals and tracking option names. Customer and supplier names are never sent.', [2540, 1280], 1800, 340, 2);
  w.code('Prepare commentary', [2600, 1460], 'prepare-commentary');
  w.when('Figures available?', [2820, 1460], '$json.ask');
  w.add('Write commentary', '@n8n/n8n-nodes-langchain.anthropic', 1, [3040, 1440], { resource: 'text', operation: 'message', modelId: { __rl: true, mode: 'id', value: 'claude-opus-5-5' }, messages: { values: [{ role: 'user', content: '={{ $json.prompt }}' }] }, simplify: true, options: { maxTokens: 2000 } }, { ...credential('anthropicApi', 'Anthropic account'), onError: 'continueRegularOutput', disabled: true });
  w.code('Shape commentary', [3480, 1440], 'shape-commentary');
  w.link('Route by permission', 'Prepare commentary', 1);
  w.chain('Prepare commentary', 'Figures available?', 'Write commentary', 'Shape commentary', 'Send response');
  w.link('Figures available?', 'Send response', 1);

  w.note('9. Failure log', 'n8n runs this branch when an execution of this workflow fails.', [-60, 780], 960, 300, 1);
  w.add('On workflow error', 'n8n-nodes-base.errorTrigger', 1, [0, 920], {});
  t.insert('Audit: failure', [240, 920], 'fpd_audit', { email: 'system', action: 'failure', detail: "={{ (($json.execution || {}).lastNodeExecuted || 'Unknown node') + ': ' + String((($json.execution || {}).error || {}).message || 'no message').slice(0, 300) }}" });
  w.chain('On workflow error', 'Audit: failure');
  return w.result();
}

// ---- 2. Demo workflow: no credentials, synthetic data only ----
function demoWorkflow() {
  const w = workflow('Financial Performance Dashboard (demo)');
  w.note('Demo', 'Runs without any credentials. Figures are synthetic, in the same shape as Xero responses, and go through the same **Build dataset** code as the live workflow.', [-60, -200], 1240, 660, 4);
  w.webhook('Open demo', [0, 0], 'GET', 'finance-dashboard-demo');
  w.code('Build page', [240, 0], pageCode({ mode: 'demo', api: 'finance-dashboard-demo-api' }));
  w.servePage('Serve page', [480, 0]);
  w.webhook('Demo API', [0, 240], 'POST', 'finance-dashboard-demo-api');
  w.add('Read choices', 'n8n-nodes-base.set', 3.4, [240, 240], { assignments: { assignments: [{ id: stableId('demo-basis'), name: 'params.basis', type: 'string', value: "={{ $json.body.basis === 'cash' ? 'cash' : 'accrual' }}" }] }, options: {} });
  w.code('Load synthetic data', [480, 240], 'load-synthetic-data');
  w.code('Build dataset', [720, 240], 'build-dataset');
  w.respond('Send response', [960, 240], "{ ok: true, role: 'viewer', data: $json.dataset }", 200);
  w.chain('Open demo', 'Build page', 'Serve page');
  w.chain('Demo API', 'Read choices', 'Load synthetic data', 'Build dataset', 'Send response');
  return w.result();
}

// ---- 3. Setup workflow: creates the three data tables and the first user ----
function setupWorkflow() {
  const w = workflow('Financial Performance Dashboard (setup)');
  const t = tableNodes(w);
  w.note('Run once', 'Put your own address in **First manager**, then execute. Creates the tables the live workflow needs. Existing tables are kept.', [-60, -200], 1440, 400, 3);
  w.add('Run setup', 'n8n-nodes-base.manualTrigger', 1, [0, 0], {});
  const create = Object.entries(TABLES).map(([table, fields], i) => w.add('Create ' + table, 'n8n-nodes-base.dataTable', 1.1, [240 + i * 220, 0], { resource: 'table', operation: 'create', tableName: table, columns: { column: Object.entries(fields).map(([name, type]) => ({ name, type })) }, options: { createIfNotExists: true } }));
  w.add('First manager', 'n8n-nodes-base.set', 3.4, [900, 0], { assignments: { assignments: [{ id: stableId('setup-email'), name: 'email', type: 'string', value: 'manager@example.com' }, { id: stableId('setup-name'), name: 'name', type: 'string', value: 'First manager' }] }, options: {} });
  w.add('Add first manager', 'n8n-nodes-base.dataTable', 1.1, [1120, 0], { resource: 'row', operation: 'upsert', dataTableId: tableRef('fpd_users'), matchType: 'allConditions', filters: where({ email: '={{ $json.email.trim().toLowerCase() }}' }), columns: columns('fpd_users', { email: '={{ $json.email.trim().toLowerCase() }}', name: '={{ $json.name }}', role: 'manager', active: true }), options: {} });
  w.chain('Run setup', ...create, 'First manager', 'Add first manager');
  return w.result();
}

const write = (path, content) => writeFileSync(root + path, content);
const json = (value) => JSON.stringify(value, null, 2) + '\n';
write('workflow/financial-performance-dashboard.json', json(liveWorkflow()));
write('workflow/demo-workflow.json', json(demoWorkflow()));
write('workflow/setup-data-tables.json', json(setupWorkflow()));

// ---- 4. Examples and the standalone page, with a fixed date so the output does not change ----
const DEMO_DATE = '2026-12-19';
const build = (basis) => {
  const [raw] = runNode('load-synthetic-data', { items: [{ today: DEMO_DATE, params: { basis } }] });
  const [result] = runNode('build-dataset', { items: [raw] });
  result.dataset.meta.extractedAt = DEMO_DATE + 'T00:00:00.000Z';
  return { raw, result };
};
const accrual = build('accrual');
write('examples/synthetic-financial-data.json', json(accrual.raw));
write('examples/sample-dashboard-output.json', json(accrual.result));
write('demo/index.html', page({ mode: 'static', data: { accrual: accrual.result.dataset, cash: build('cash').result.dataset } }));
console.log('Built 3 workflows, 2 examples and the demo page.');
