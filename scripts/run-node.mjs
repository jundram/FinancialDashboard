// Runs the body of an n8n Code node outside n8n, with stand-ins for the n8n helpers it uses.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
export const root = fileURLToPath(new URL('..', import.meta.url));
export const nodeSource = (name) => readFileSync(`${root}src/nodes/${name}.js`, 'utf8');
export function runNode(name, { items = [{}], nodes = {}, staticData = {} } = {}) {
  const wrap = (list) => { const all = list.map((json) => ({ json })); return { first: () => all[0], all: () => all }; };
  const reference = (node) => { if (!(node in nodes)) throw new Error(`Node '${node}' hasn't been executed`); return wrap(nodes[node]); };
  const run = new Function('$input', '$', '$getWorkflowStaticData', '$json', nodeSource(name));
  return run(wrap(items), reference, () => staticData, items[0]).map((i) => i.json);
}
