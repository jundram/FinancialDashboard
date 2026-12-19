// Pure calculations used by the dashboard page. Also loaded directly by the tests.
const Calc = (() => {
  const RANGES = { m3: 3, m6: 6, m12: 12 };
  // Months are indexes into dataset.months (oldest first, complete months only).
  // The comparison is always the same months one year earlier, so seasonality does not distort it.
  function selectMonths(data, range) {
    const last = data.months.length - 1;
    let length = RANGES[range] || 12;
    if (range === 'fy') {
      const end = data.meta.financialYearEndMonth || 12;
      length = ((Number(data.months[last].slice(5)) - end - 1 + 24) % 12) + 1;
    }
    const current = Array.from({ length }, (_, i) => last - length + 1 + i);
    return { current, previous: current.map((m) => m - 12).filter((m) => m >= 0) };
  }
  function aggregate(data, months, options) {
    const wanted = new Set(months);
    const t = { revenue: 0, directCosts: 0, otherIncome: 0, operatingExpenses: 0 };
    for (const [m, o, a, amount] of data.entries) if (wanted.has(m) && (!options || options.has(o))) t[data.accounts[a].section] += amount;
    t.grossProfit = t.revenue - t.directCosts;
    t.netProfit = t.grossProfit + t.otherIncome - t.operatingExpenses;
    t.expenses = t.directCosts + t.operatingExpenses;
    t.grossMargin = t.revenue ? t.grossProfit / t.revenue : null;
    t.netMargin = t.revenue ? t.netProfit / t.revenue : null;
    t.missingMonths = months.filter((m) => data.totals[m] === null).length;
    return t;
  }
  function expenseAccounts(data, months, options) {
    const wanted = new Set(months);
    const sums = new Map();
    for (const [m, o, a, amount] of data.entries) {
      if (!wanted.has(m) || (options && !options.has(o)) || !/directCosts|operatingExpenses/.test(data.accounts[a].section)) continue;
      sums.set(a, (sums.get(a) || 0) + amount);
    }
    return [...sums].map(([a, amount]) => ({ account: a, name: data.accounts[a].name, amount })).sort((x, y) => y.amount - x.amount);
  }
  // A slice cannot be negative: net credits are reported separately instead of being drawn.
  function expenseShares(list, top) {
    const positive = list.filter((e) => e.amount > 0);
    const total = positive.reduce((s, e) => s + e.amount, 0);
    const rest = positive.slice(top);
    const slices = positive.slice(0, top).concat(rest.length ? [{ name: 'Other', amount: rest.reduce((s, e) => s + e.amount, 0) }] : []);
    return { slices: slices.map((s) => ({ ...s, share: total ? s.amount / total : 0 })), credits: list.filter((e) => e.amount < 0) };
  }
  const change = (now, before) => (before ? (now - before) / Math.abs(before) : null);
  return { selectMonths, aggregate, expenseAccounts, expenseShares, change };
})();
if (typeof module !== 'undefined') module.exports = Calc;
