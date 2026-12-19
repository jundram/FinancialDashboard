import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { root } from '../scripts/run-node.mjs';
const workflows = readdirSync(root + 'workflow').map((f) => [f, JSON.parse(readFileSync(root + 'workflow/' + f, 'utf8'))]);

test('T17 every connection and every $() reference points to a node that exists', () => {
  for (const [file, w] of workflows) {
    const names = new Set(w.nodes.map((n) => n.name));
    assert.equal(names.size, w.nodes.length, file + ' has duplicate names');
    const linked = new Set();
    for (const [from, out] of Object.entries(w.connections)) { assert.ok(names.has(from), from); for (const c of out.main.flat()) { assert.ok(names.has(c.node), c.node); linked.add(c.node); } }
    for (const n of w.nodes) {
      for (const [, ref] of JSON.stringify(n.parameters).replace(/\\"/g, '"').matchAll(/\$\('([^']+)'\)/g)) assert.ok(names.has(ref), `${file}: ${n.name} refers to ${ref}`);
      if (!/stickyNote|[tT]rigger|webhook$/.test(n.type)) assert.ok(linked.has(n.name), `${file}: ${n.name} is not connected`);
    }
  }
});
test('T18 workflows contain no credential IDs, tokens, real addresses or data, and Xero is only read', () => {
  for (const [file, w] of workflows) {
    const text = JSON.stringify(w);
    assert.equal(/eyJ[\w-]{20,}|Bearer [\w-]{20,}|client_secret/i.test(text), false, file);
    for (const [address] of text.matchAll(/[\w.+-]+@[\w-]+\.[a-z]{2,}\b/gi)) assert.match(address, /@example\.com$|^chart\.js@/, file);
    assert.deepEqual(w.pinData, {}); assert.equal('staticData' in w, false); assert.equal(w.active, false);
    for (const n of w.nodes) {
      for (const c of Object.values(n.credentials || {})) assert.equal(c.id, '');
      if (n.type.endsWith('httpRequest')) { assert.match(n.parameters.url, /^https:\/\/api\.xero\.com\//); assert.equal(n.parameters.method ?? 'GET', 'GET'); }
    }
  }
});
