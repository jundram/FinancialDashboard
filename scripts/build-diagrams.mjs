// Draws the three diagrams as SVG. Node names in diagram C are checked against the generated workflow.
import { readFileSync, writeFileSync } from 'node:fs';
import { root } from './run-node.mjs';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const C = { blue: ['#dbeafe', '#2563eb'], green: ['#d1fae5', '#059669'], violet: ['#ede9fe', '#7c3aed'], amber: ['#fef3c7', '#d97706'], red: ['#fee2e2', '#dc2626'], grey: ['#f1f5f9', '#64748b'] };
const FONT = "font-family=\"Inter,'Segoe UI',Arial,sans-serif\"";
const text = (x, y, s, size, weight = 400, fill = '#0f172a', anchor = 'middle') => `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" ${FONT}>${esc(s)}</text>`;
const box = (x, y, w, h, title, lines = [], colour = 'blue') => {
  const top = y + h / 2 - (lines.length * 19) / 2 + 6;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C[colour][0]}" stroke="${C[colour][1]}" stroke-width="2"/>` + text(x + w / 2, top, title, 17, 700) + lines.map((l, i) => text(x + w / 2, top + 21 + i * 19, l, 14, 400, '#334155')).join('');
};
const zone = (x, y, w, h, title, fill = '#f4faf9') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="${fill}" stroke="#a7d3cc" stroke-width="1.5"/>` + text(x + 20, y + 29, title, 16, 700, '#065f46', 'start');
const arrow = (points, label, at, dashed) => `<polyline points="${points.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#475569" stroke-width="2"${dashed ? ' stroke-dasharray="6 5"' : ''} marker-end="url(#a)"/>` + (label ? `<rect x="${at[0] - label.length * 3.7 - 6}" y="${at[1] - 14}" width="${label.length * 7.4 + 12}" height="20" rx="5" fill="#fff" opacity=".94"/>` + text(at[0], at[1], label, 14, 600, '#334155') : '');
const save = (name, w, h, title, sub, body) => writeFileSync(`${root}diagrams/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(title)}"><defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="#475569"/></marker></defs><rect width="${w}" height="${h}" fill="#fff"/>${text(40, 50, title, 28, 700, '#0f172a', 'start')}${text(40, 78, sub, 16, 400, '#475569', 'start')}${body}</svg>\n`);

// ---- A. Business process ----
{
  const lanes = ['Business user', 'Dashboard', 'n8n', 'Xero']; const y = (i) => 110 + i * 165; let b = '';
  lanes.forEach((l, i) => { b += `<rect x="40" y="${y(i)}" width="1520" height="150" rx="14" fill="${i % 2 ? '#f8fafc' : '#eef7f5'}" stroke="#d5e6e3"/>` + text(62, y(i) + 80, l, 17, 700, '#065f46', 'start'); });
  const s = (lane, x, w, t, lines, c) => box(x, y(lane) + 30, w, 90, t, lines, c);
  b += s(0, 200, 170, 'Open dashboard', ['in a browser'], 'blue') + s(2, 200, 170, 'Email a code', ['to registered users'], 'violet') + s(0, 430, 170, 'Enter code', ['valid 10 minutes'], 'blue');
  b += s(2, 660, 190, 'Stored figures', ['recent enough?'], 'amber') + s(3, 660, 190, 'Return reports', ['read only'], 'green') + s(2, 925, 200, 'Calculate and check', ['against Xero totals'], 'violet');
  b += s(1, 925, 200, 'Show the figures', ['KPIs, charts, tables'], 'green') + s(0, 925, 200, 'Choose views', ['period, basis, tracking'], 'blue') + s(0, 1200, 160, 'Review results', ['with the team'], 'blue') + s(0, 1400, 140, 'Decide', ['and follow up'], 'blue');
  b += arrow([[285, y(0) + 120], [285, y(2) + 28]]) + arrow([[370, y(2) + 75], [515, y(2) + 75], [515, y(0) + 122]]) + arrow([[600, y(0) + 75], [755, y(0) + 75], [755, y(2) + 28]]);
  b += arrow([[755, y(2) + 120], [755, y(3) + 28]], 'No', [755, y(3) - 2]) + arrow([[850, y(3) + 75], [1025, y(3) + 75], [1025, y(2) + 122]]);
  b += arrow([[850, y(2) + 60], [888, y(2) + 60], [888, y(1) + 75], [923, y(1) + 75]], 'Yes', [888, y(2) + 4]) + arrow([[1025, y(2) + 30], [1025, y(1) + 122]]);
  b += arrow([[1000, y(1) + 30], [1000, y(0) + 122]]) + arrow([[1050, y(0) + 120], [1050, y(1) + 28]]) + arrow([[1125, y(0) + 75], [1198, y(0) + 75]]) + arrow([[1360, y(0) + 75], [1398, y(0) + 75]]);
  save('business-process-flow', 1600, 790, 'Business process flow', 'From opening the dashboard to a decision', b);
}
// ---- B. System architecture ----
{
  let b = zone(330, 110, 850, 610, 'n8n automation engine');
  b += box(40, 190, 220, 110, 'Business user', ['Viewer or manager', 'Any modern browser'], 'blue') + box(40, 430, 220, 120, 'Dashboard interface', ['HTML and Chart.js', 'Views, filters, CSV'], 'blue');
  b += box(370, 170, 230, 100, 'Sign-in and roles', ['Emailed code, sessions', 'Audit log'], 'violet') + box(370, 440, 230, 100, 'Dashboard API', ['Two webhooks', 'Permission on every call'], 'violet');
  b += box(660, 440, 220, 100, 'Extract store', ['Workflow static data', 'Reused for 4 hours'], 'amber') + box(930, 170, 220, 100, 'Xero retrieval', ['OAuth 2.0, rate limits', 'Batches and pages'], 'green');
  b += box(930, 305, 220, 100, 'Data transformation', ['Accounts by Xero type', 'Own transfers removed'], 'green') + box(930, 440, 220, 100, 'Calculations', ['Profit, cash, ageing', 'Checked against Xero'], 'green');
  b += box(370, 600, 230, 90, 'n8n data tables', ['Users, codes, audit'], 'grey') + box(660, 600, 490, 90, 'n8n credentials (encrypted)', ['Xero OAuth 2.0, signing secret, SMTP'], 'grey');
  b += box(1250, 170, 310, 100, 'Xero Accounting API', ['Only financial data source', 'GET requests only'], 'green') + box(1250, 305, 310, 90, 'Email server (SMTP)', ['Sign-in codes only'], 'grey') + box(1250, 440, 310, 100, 'AI commentary (optional)', ['Off by default', 'Never customer names'], 'grey');
  b += arrow([[150, 300], [150, 428]]) + arrow([[262, 475], [368, 475]], 'request', [315, 466]) + arrow([[368, 515], [262, 515]], 'figures', [315, 536]) + arrow([[485, 440], [485, 272]]) + arrow([[600, 475], [658, 475]]) + arrow([[658, 515], [602, 515]]);
  b += arrow([[770, 440], [770, 220], [928, 220]], 'when old', [770, 330]) + arrow([[1150, 205], [1248, 205]]) + arrow([[1248, 240], [1152, 240]]) + arrow([[1040, 270], [1040, 303]]) + arrow([[1040, 405], [1040, 438]]) + arrow([[930, 490], [882, 490]]);
  b += arrow([[600, 195], [640, 195], [640, 145], [1215, 145], [1215, 350], [1248, 350]]) + arrow([[770, 540], [770, 572], [1215, 572], [1215, 490], [1248, 490]], '', null, true) + arrow([[370, 250], [350, 250], [350, 645], [368, 645]]);
  save('system-architecture', 1600, 750, 'System architecture', 'Dashed line: optional, switched off in the published workflow', b);
}
// ---- C. n8n workflow ----
{
  const live = JSON.parse(readFileSync(root + 'workflow/financial-performance-dashboard.json', 'utf8')); const names = new Set(live.nodes.map((n) => n.name)); let b = '';
  const W = 176; const H = 62; const at = (c) => 60 + c * 190;
  const row = (y, title, start, list, colour) => { const x = at(start) - 16; b += zone(x, y, list.length * 190 + 18, 130, title); list.forEach((item, i) => { const [name, note] = [].concat(item); if (!names.has(name)) throw new Error('Not in workflow: ' + name); b += box(at(start + i), y + 48, W, H, name.replace('Xero: ', ''), note ? [note] : [], colour).replace(/font-size="17"/g, 'font-size="14"').replace(/font-size="14"/g, 'font-size="12.5"'); if (i) b += arrow([[at(start + i) - 14, y + 79], [at(start + i) - 2, y + 79]]); }); };
  row(110, 'Page', 0, ['Open dashboard', 'Build page', 'Serve page'], 'blue');
  row(110, 'On failure', 5, ['On workflow error', 'Audit: failure'], 'red');
  row(270, 'API entry', 0, [['Dashboard API', 'webhook trigger'], ['Settings', 'no secrets'], ['Read request', 'cleans input'], ['Route by action', '3 routes']], 'violet');
  row(430, 'Route 1: request a code', 0, ['Find user', 'Recent codes', 'Random for code', 'Prepare login code', 'Hash login code', 'Respond: code requested', 'Save login code', 'Email the code'], 'amber');
  row(590, 'Route 2: verify the code', 0, ['Hash submitted code', 'Find login code', 'Check code', 'Record attempt', 'New session token', 'Start session', 'Audit: sign-in', 'Respond: signed in'], 'amber');
  row(750, 'Route 3: load figures', 0, [['Hash request token', 'authentication'], 'Find session', ['Find session user', 'still active?'], ['Check session', 'current role'], 'Route by permission', ['Check cache', 'basis and tracking'], 'Read from Xero?'], 'violet');
  row(910, 'Xero data retrieval (OAuth 2.0, read only, stops at the rate limit)', 0, ['Xero: organisation', 'Xero: tracking categories', ['Plan extraction', '24 months'], ['Xero: profit and loss', '24 calls'], 'Xero: chart of accounts', 'Xero: balance sheet', ['Plan bank periods', '12 months']], 'green');
  row(1070, 'Xero data retrieval, continued', 0, [['Xero: bank summary', '12 calls'], 'Xero: bank transfers', ['Xero: open invoices', 'paged'], ['Xero: open bills', 'paged']], 'green');
  row(1230, 'Transform, check and serve', 0, ['Collect responses', ['Build dataset', 'financial calculations'], ['Store extract', 'complete only'], 'Audit: Xero extract', ['Serve data', 'or earlier figures'], 'Send response'], 'blue');
  row(1390, 'Optional AI commentary (disabled by default)', 0, ['Prepare commentary', 'Figures available?', 'Write commentary', 'Shape commentary'], 'grey');
  const spine = 24; const first = at(0) + 88;
  b += `<polyline points="${at(3) + 88},380 ${at(3) + 88},416 ${spine},416 ${spine},829" fill="none" stroke="#475569" stroke-width="2"/>`;
  for (const y of [509, 669, 829]) b += arrow([[spine, y], [at(0) - 2, y]]);
  const next = (column, y, label) => arrow([[at(column) + 88, y - 50], [at(column) + 88, y - 15], [first, y - 15], [first, y - 2]], label, label ? [at(column) + 88, y - 24] : null);
  b += next(6, 910, 'yes') + next(6, 1070) + next(3, 1230);
  b += arrow([[at(6) + W, 829], [1420, 829], [1420, 1215], [at(4) + 88, 1215], [at(4) + 88, 1276]], 'no: use stored figures', [1310, 1207]);
  save('n8n-workflow-overview', 1640, 1550, 'n8n workflow architecture', 'Main path of the live workflow, using the real node names. The second retrieval row continues from the first.', b);
}
