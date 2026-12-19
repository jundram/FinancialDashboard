// Local stand-ins for Xero and for an email server, so the live workflow can run without real accounts.
import { createServer } from 'node:http';
import { createServer as createTcpServer } from 'node:net';
import { runNode } from '../../scripts/run-node.mjs';

export async function startXero(port) {
  const state = { calls: [], refreshed: 0, failReport: false, manyInvoices: false, openNow: 0, mostAtOnce: 0 };
  const today = new Date().toISOString().slice(0, 10);
  const feeds = Object.fromEntries(['accrual', 'cash'].map((basis) => [basis, runNode('load-synthetic-data', { items: [{ today, params: { basis } }] })[0].responses]));
  // 2,350 small invoices on three pages, and a Balance Sheet that includes them.
  const many = Array.from({ length: 2350 }, (_, i) => ({ ...feeds.cash.openInvoices[0].Invoices[0], InvoiceID: 'many-' + i, DateString: '2026-01-05T00:00:00', DueDateString: '2026-02-04T00:00:00', AmountDue: 10.1 }));
  const manySheet = structuredClone(feeds.cash.balanceSheetToday);
  manySheet.Reports[0].Rows.flatMap((s) => s.Rows || []).find((r) => r.Cells[0].Value === 'Accounts Receivable').Cells[1].Value = '23735.00';
  const server = createServer(async (request, response) => {
    state.mostAtOnce = Math.max(state.mostAtOnce, ++state.openNow);
    if (request.url === '/token') { state.openNow--; state.refreshed += 1; response.writeHead(200, { 'Content-Type': 'application/json' }); return response.end(JSON.stringify({ access_token: 'test-access-token', refresh_token: 'test-refresh-token', token_type: 'Bearer', expires_in: 1800 })); }
    const url = new URL(request.url, 'http://localhost'); const q = url.searchParams; const path = url.pathname.replace('/api.xro/2.0/', '');
    state.calls.push({ method: request.method, path, query: Object.fromEntries(q) });
    await new Promise((r) => setTimeout(r, 30));
    const reply = (status, body, headers = {}) => { state.openNow--; response.writeHead(status, { 'Content-Type': 'application/json', ...headers }); response.end(JSON.stringify(body)); };
    if (request.headers.authorization !== 'Bearer test-access-token') return reply(401, { Title: 'Unauthorized' });
    if (request.headers['xero-tenant-id'] !== 'test-tenant') return reply(403, { Title: 'Forbidden' });
    const feed = feeds[q.get('paymentsOnly') === 'true' ? 'cash' : 'accrual']; const month = (q.get('fromDate') || '').slice(0, 7);
    if (path === 'Reports/ProfitAndLoss') {
      if (state.failReport) return reply(429, { Title: 'Too Many Requests' }, { 'Retry-After': '200' });
      if (q.get('trackingCategoryID') !== feed.categoryId) return reply(400, { Message: 'Wrong tracking category' });
      return reply(200, feed.profitAndLoss[feed.periods.findIndex((p) => p.key === month)]);
    }
    if (path === 'Reports/BankSummary') return reply(200, feed.bankSummary[feed.bankPeriods.findIndex((p) => p.key === month)]);
    if (state.manyInvoices && path === 'Reports/BalanceSheet') return reply(200, manySheet);
    if (state.manyInvoices && path === 'Invoices' && q.get('where') === 'Type=="ACCREC"') { const size = Number(q.get('pageSize')); const page = Number(q.get('page')); return reply(200, { Invoices: many.slice((page - 1) * size, page * size) }); }
    const fixed = { Organisation: feed.organisation, TrackingCategories: feed.trackingCategories, Accounts: feed.accounts, 'Reports/BalanceSheet': feed.balanceSheetToday, BankTransfers: feed.bankTransfers };
    if (path in fixed) return reply(200, fixed[path]);
    if (path === 'Invoices') return reply(200, q.get('where') === 'Type=="ACCREC"' ? feed.openInvoices[0] : feed.openBills[0]);
    return reply(404, {});
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { state, close: () => server.close() };
}

export async function startMail(port) {
  const messages = [];
  const server = createTcpServer((socket) => {
    let data = null; let buffer = '';
    const say = (line) => socket.write(line + '\r\n');
    say('220 localhost');
    socket.on('error', () => {});
    socket.on('data', (chunk) => {
      buffer += chunk; let end;
      while ((end = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        if (data !== null) { if (line === '.') { messages.push(data); data = null; say('250 OK'); } else data += line + '\n'; continue; }
        if (/^DATA/i.test(line)) { data = ''; say('354 Go ahead'); } else if (/^QUIT/i.test(line)) { say('221 Bye'); socket.end(); } else say('250 OK');
      }
    });
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { messages, close: () => server.close() };
}
