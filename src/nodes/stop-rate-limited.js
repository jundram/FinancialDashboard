// Xero answered 429. The remaining calls are skipped, and Store extract notes how long Xero asked us to wait.
const answers = ['Xero: organisation', 'Xero: tracking categories', 'Xero: profit and loss'].flatMap((node) => {
  try { return $(node).all().map((i) => i.json); } catch (e) { return []; /* not reached in this run */ }
}).filter((r) => r.statusCode === 429);
const retryAfter = Math.max(60, ...answers.map((r) => Number((r.headers || {})['retry-after']) || 0));
return [{ json: { complete: false, retryAfter, dataset: { warnings: ['Xero\'s rate limit was reached.'] } } }];
