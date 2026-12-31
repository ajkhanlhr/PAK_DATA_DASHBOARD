const num = (x) => (x === null || x === undefined || x === '' ? null : +x);
dash.calc('accounts2023', {title: 'Industry accounts, 2023', description: 'The 2023 rows of the industry accounts', inputs: ['accounts'],
  fn: (accounts) => accounts.filter((r) => +r.year === 2023)});
dash.calc('facts', {title: 'Figures quoted in the text', description: 'Picks out highs, lows, totals and shares from the other sources',
  inputs: ['macro', 'subsector', 'lsm', 'textile', 'accounts2023', 'countries', 'people'],
  fn: (macro, subsector, lsm, textile, accounts, countries, people) => {
    if (![macro, subsector, lsm, textile, accounts, countries, people].every((x) => x && x.length)) return [];
    const top = (rows, key) => rows.reduce((a, b) => (+b[key] > +a[key] ? b : a));
    const low = (rows, key) => rows.reduce((a, b) => (+b[key] < +a[key] ? b : a));
    const sum = (rows, key) => rows.reduce((t, r) => t + +r[key], 0);
    const last = top(macro, 'year'), peak = top(macro, 'investment'), fast = top(subsector, 'q1_fy27'), slow = low(subsector, 'q1_fy27');
    const industries = accounts.filter((r) => r.sector !== 'All sectors' && r.margin_pct !== null && r.margin_pct !== ''), rich = top(industries, 'margin_pct'), poor = low(industries, 'margin_pct');
    const buyer = top(countries, 'exports_fy24'), supplier = top(countries, 'imports_fy24'), p = (m) => people.find((r) => r.measure === m);
    const f = (id, value, name = '') => ({id, name, value: Math.round(value * 100) / 100});
    return [f('last_year', +last.year), f('remit_pct', +last.remittances_pct_gdp), f('exp_pct', +last.exports), f('inv_last', +last.investment), f('inv_peak', +peak.investment), f('inv_peak_year', +peak.year),
      f('fast', +fast.q1_fy27, fast.subsector.toLowerCase()), f('slow', +slow.q1_fy27, slow.subsector.toLowerCase()),
      f('tex_total', sum(textile, 'fy27_usd_m') / 1000), f('tex_growth', (sum(textile, 'fy27_usd_m') / sum(textile, 'fy26_usd_m') - 1) * 100),
      f('lsm_top', +top(lsm, 'points').points, top(lsm, 'points').industry.toLowerCase()), f('lsm_low', +low(lsm, 'points').points, low(lsm, 'points').industry.toLowerCase()),
      f('mar_top', +rich.margin_pct, rich.sector.toLowerCase()), f('mar_low', +poor.margin_pct, poor.sector.toLowerCase()),
      f('buyer', +buyer.exports_fy24 / 1000, buyer.country), f('supplier', +supplier.imports_fy24 / 1000, supplier.country),
      f('life0', +p('Life expectancy').first_value), f('life1', +p('Life expectancy').latest_value), f('elec', +p('People with electricity').latest_value), f('stunt', +p('Children under five who are stunted').latest_value)];
  }});
const FY = (y) => 2000 + +y.slice(2), r1 = (x) => Math.round(x * 100) / 100, share = (a, b) => (num(a) === null || !num(b) ? null : r1(100 * a / b));
dash.calc('fiscalgdp', {title: 'Government accounts as shares', description: 'Actual revenue, spending and deficit divided by GDP, and interest divided by revenue', inputs: ['budgetactual', 'moneyyearly'],
  fn: (rows, money) => {
    const gdp = Object.fromEntries((money || []).map((r) => [r.year, num(r.gdp_rs_bn)]));
    return (rows || []).map((r) => { const g = gdp[FY(r.year)] || num(r.gdp_rs_bn); return {year: r.year, revenue: share(r.revenue, g), spending: share(r.spending, g), deficit: share(-r.balance, g), interest: share(r.interest, r.revenue)}; });
  }});
dash.calc('budgetshare', {title: 'Federal budget shares', description: 'Each part of the planned budget divided by the whole, with tax targets beside tax collected', inputs: ['budgetplan', 'budgetactual'],
  fn: (plan, actual) => (plan || []).map((r) => ({year: r.year, interest: share(r.interest, r.total), defence: share(r.defence, r.total), development: share(r.development, r.total), tax_target: num(r.tax_target),
    collected: num((actual || []).find((a) => a.year === r.year)?.fbr_collected)}))});
const PARTS = [['interest', 'Interest'], ['defence', 'Defence'], ['grants', 'Grants and transfers'], ['subsidies', 'Subsidies'], ['pensions', 'Pensions'], ['civil_government', 'Civil government'], ['development', 'Development']];
dash.calc('budgetnow', {title: 'Latest federal budget', description: 'Each part as a share of the whole', inputs: ['budgetplan'],
  fn: (plan) => { const r = (plan || []).at(-1); if (!r) return []; const rows = PARTS.map(([k, part]) => ({part, share: share(r[k], r.total), amount: num(r[k])})).filter((x) => x.amount !== null);
    const left = +r.total - rows.reduce((t, x) => t + x.amount, 0); return [...rows, {part: 'Reserve and net lending', share: share(left, r.total), amount: r1(left)}].sort((a, b) => b.share - a.share); }});
dash.calc('realrate', {title: 'Policy rate less inflation', description: 'Monthly policy rate minus inflation, since 2000', inputs: ['monthly'],
  fn: (rows) => (rows || []).filter((r) => r.month >= '2000' && num(r.policy_rate) !== null && num(r.inflation) !== null).map((r) => ({month: r.month, real: r1(r.policy_rate - r.inflation)}))});
// every figure the sentences use, by name
const day = (d) => d3.utcFormat('%-d %B %Y')(new Date(d + 'T00:00:00Z')), mon = (m) => d3.utcFormat('%B %Y')(new Date(m + '-01T00:00:00Z'));
dash.calc('figures', {title: 'Figures used in the sentences', description: 'Headline readings and values worked out from the other sources', inputs: ['kpis', 'macro', 'moneyyearly', 'worldmore', 'budgetplan', 'fiscalgdp', 'budgetactual', 'monthly', 'ratedecisions', 'moneymarket', 'bankmargin', 'people'],
  fn: (...all) => {
    if (!all.every((x) => x && x.length)) return [];
    const [kpis, macro, money, more, plan, fgdp, actual, monthly, rates, market, margin, people] = all, F = {};
    for (const k of kpis) { F[k.id] = num(k.value); F[k.id + '_prev'] = num(k.previous); F[k.id + '.period'] = k.period.replace('-', ' to '); F[k.id + '.with'] = k.compared_with; }
    const at = (rows, key) => rows.filter((r) => num(r[key]) !== null).at(-1), m = macro.at(-1), peak = macro.reduce((a, b) => (+b.investment > +a.investment ? b : a));
    const set = (o) => Object.assign(F, o);
    set({real: F.policy - F.cpi, basket: 1000 + 10 * F.cpi, gdp_avg: d3.mean(macro, (r) => +r.gdp_growth), invest: +m.investment, invest_peak: +peak.investment, invest_peak_year: +peak.year, exp_pct: +m.exports, wb_year: +m.year, wb_year_t: String(m.year), imp_ratio: F.imports / F.exports,
      months: +at(money, 'reserve_months').reserve_months, education: +at(money, 'education').education, it: +at(more, 'it_exports_usd_bn').it_exports_usd_bn, net: +at(more, 'internet').internet, net_year: String(at(more, 'internet').year),
      mcap_gdp: +at(more, 'market_value_pct').market_value_pct, fdi_gdp: 100 * at(more, 'fdi_usd_bn').fdi_usd_bn / m.gdp_usd_bn});
    const P = plan.at(-1), P1 = plan.at(-2), P0 = plan[0], f = fgdp.at(-1), a = actual.at(-1), s = (k, r) => 100 * r[k] / r.total;
    let low = 0; for (let i = fgdp.length - 2; i >= 0 && fgdp[i].deficit > f.deficit; i--) low++;
    set({plan_year: P.year, old_year: P0.year, plan_total: +P.total, plan_growth: 100 * (P.total / P1.total - 1), plan_count: plan.length, tax_target: +P.tax_target, tax_jump: 100 * (P.tax_target / a.fbr_collected - 1), int_share: s('interest', P), def_share: s('defence', P), dev_share: s('development', P), def_share_old: s('defence', P0), dev_share_old: s('development', P0),
      actual_year: f.year, deficit: f.deficit, int_rev: f.interest, deficit_low_years: low + 1});
    const change = rates.filter((r, i) => i && +r.rate !== +rates[i - 1].rate).at(-1), hi = monthly.reduce((x, r) => (num(r.policy_rate) > num(x.policy_rate) ? r : x)), g = margin.at(-1), pick = (n) => +market.find((r) => r.instrument.includes(n))?.rate;
    set({rate_changed: day(change.date), rate_peak: +hi.policy_rate, rate_peak_month: mon(hi.month), kibor: pick('each other, 1 year'), bill: pick('Government borrows, 3 months'), deposit: +g.deposit, margin_month: mon(g.month)});
    const p = (n) => people.find((r) => r.measure === n), st = p('Children under five who are stunted');
    set({stunt: +st.latest_value, stunt_year: +st.latest_year, women: +p('Women’s workforce rate as a share of men’s').latest_value, life_year: String(p('Life expectancy').latest_year), elec_year: String(p('People with electricity').latest_year)});
    return Object.entries(F).map(([id, value]) => ({id, value}));
  }});

dash.calc('commodityindex', {title: 'World price index', description: 'Each price divided by its 2010 average', inputs: ['commodities'],
  fn: (rows) => {
    const keys = ['crude_oil', 'palm_oil', 'cotton'], base = {};
    for (const k of keys) { const v = rows.filter((r) => r.month.startsWith('2010')).map((r) => +r[k]); base[k] = v.reduce((a, b) => a + b, 0) / v.length; }
    return rows.map((r) => ({month: r.month, ...Object.fromEntries(keys.map((k) => [k, Math.round(1000 * r[k] / base[k]) / 10]))}));
  }});
const GOOD = 'var(--color-ok)', BAD = 'var(--color-bad)';
document.querySelectorAll('.pk i[data-c]').forEach((i) => { i.style.background = dash.colors[+i.dataset.c]; });

// single values
const cell = (el) => {
  const s = dash.data(el.dataset.source);
  if (s.status !== 'ok') return null;
  const [k, v] = el.dataset.where.split('=');
  const row = (s.data || []).find((r) => String(r[k]) === v);
  return row ? row[el.dataset.field] : null;
};
const minus = (t) => t.replace('-', '−');
dash.draw('v', (el) => { const x = num(cell(el)); el.textContent = x === null ? '—' : minus(d3.format(el.dataset.f)(x)); });
dash.draw('t', (el) => { el.textContent = cell(el) || '—'; });
dash.draw('chg', (el) => {
  const x = num(cell(el)); el.textContent = x === null ? '—' : (x > 0 ? '▲ ' : x < 0 ? '▼ ' : '') + minus(d3.format(el.dataset.f)(x));
  el.classList.toggle('pk-good', !!x && (x > 0) === (el.dataset.good === 'up'));
  el.classList.toggle('pk-bad', !!x && (x > 0) !== (el.dataset.good === 'up'));
});

// charts
const ready = (el, id) => {
  const s = dash.data(id);
  if (s.status === 'loading') return null;
  el.classList.remove('dash-skeleton');
  if (s.status !== 'ok') { el.replaceChildren(); el.textContent = s.status === 'error' ? 'This chart could not load its data.' : ''; return null; }
  el.replaceChildren();
  return s.data;
};
const tipFor = (el) => {
  const t = d3.select(el).append('div').attr('class', 'pk-tip').style('display', 'none');
  return {show(lines, x, y) {
    t.style('display', 'block').selectAll('div').data(lines).join('div').text((d) => d);
    const n = t.node(), w = el.clientWidth;
    t.style('left', Math.max(0, Math.min(x + 12, w - n.offsetWidth)) + 'px').style('top', Math.max(0, y - n.offsetHeight - 8) + 'px');
  }, hide() { t.style('display', 'none'); }};
};
function lines(el, rows, {x, series, f = '.1f', label, unit = '%', pre = '', log}) {
  const W = el.clientWidth, H = 260, m = {t: 10, r: 52, b: 24, l: 42};
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', label);
  const xs = d3.scalePoint(rows.map((r) => r[x]), [m.l, W - m.r]);
  const all = rows.flatMap((r) => series.map((s) => num(r[s.key]))).filter((v) => v !== null);
  const ys = log ? d3.scaleLog([d3.min(all), d3.max(all)], [H - m.b, m.t]) : d3.scaleLinear([Math.min(d3.min(all), 0), d3.max(all)], [H - m.b, m.t]).nice(5);
  const ticks = log ? ys.ticks().filter((v) => Number.isInteger(Math.log10(v))) : ys.ticks(5);
  svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', ys).attr('y2', ys).style('stroke', (d) => (d === 0 ? 'var(--cds-chart-axis)' : 'var(--cds-chart-grid)'));
  svg.append('g').selectAll('text').data(ticks).join('text').attr('x', m.l - 6).attr('y', ys).attr('dy', '.32em').attr('text-anchor', 'end').text((d) => minus(d3.format(',')(d)));
  const every = Math.ceil(rows.length / Math.max(2, Math.floor((W - 80) / 62)));
  const n = rows.length - 1;
  svg.append('g').selectAll('text').data(rows.filter((r, i) => (n - i) % every === 0)).join('text').attr('x', (r) => xs(r[x])).attr('y', H - 6).attr('text-anchor', 'middle').text((r) => r[x]);
  const ends = [];
  for (const s of series) {
    const ok = (r) => num(r[s.key]) !== null;
    svg.append('path').attr('d', d3.line().defined(ok).x((r) => xs(r[x])).y((r) => ys(+r[s.key]))(rows)).attr('fill', 'none').attr('stroke-width', 2).attr('stroke-linejoin', 'round').style('stroke', s.color);
    svg.append('g').selectAll('circle').data(rows.filter((r, i) => ok(r) && (i === n || ((i === 0 || !ok(rows[i - 1])) && (i === n || !ok(rows[i + 1])))))).join('circle').attr('cx', (r) => xs(r[x])).attr('cy', (r) => ys(+r[s.key])).attr('r', 4).style('fill', s.color);
    if (ok(rows[n])) ends.push({v: +rows[n][s.key], y: ys(+rows[n][s.key])});
  }
  ends.sort((a, b) => a.y - b.y).forEach((e, i) => { if (i && e.y < ends[i - 1].y + 14) e.y = ends[i - 1].y + 14; });
  svg.append('g').selectAll('text').data(ends).join('text').attr('class', 'val').attr('x', W - m.r + 8).attr('y', (e) => e.y).attr('dy', '.32em').text((e) => minus(d3.format(f)(e.v)));
  const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-reference)').style('display', 'none');
  const tip = tipFor(el);
  svg.append('rect').attr('x', m.l).attr('width', Math.max(0, W - m.l - m.r)).attr('height', H).attr('fill', 'transparent')
    .on('pointermove pointerdown', (ev) => {
      const [px, py] = d3.pointer(ev);
      const r = rows[d3.leastIndex(rows, (a, b) => Math.abs(xs(a[x]) - px) - Math.abs(xs(b[x]) - px))];
      rule.style('display', null).attr('x1', xs(r[x])).attr('x2', xs(r[x]));
      tip.show([String(r[x]), ...series.map((s) => `${s.name}: ${num(r[s.key]) === null ? 'not published' : pre + minus(d3.format(f)(+r[s.key])) + unit}`)], xs(r[x]), py);
    }).on('pointerleave', () => { rule.style('display', 'none'); tip.hide(); });
}
function bars(el, rows, {name, value, f = '.1f', label, signed, group, color, extra}) {
  const W = el.clientWidth, rh = 24;
  let y = 4; const items = [];
  let g = null;
  for (const r of rows) { if (group && r[group] !== g) { g = r[group]; y += items.length ? 12 : 0; items.push({head: g, y}); y += rh; } items.push({r, y}); y += rh; }
  const H = y + 4;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', label);
  const bar = items.filter((d) => d.r);
  const names = svg.append('g').selectAll('text').data(items).join('text').attr('x', 0).attr('y', (d) => d.y + rh / 2).attr('dy', '.32em').attr('class', (d) => (d.head ? 'val' : null)).style('font-weight', (d) => (d.head ? 'var(--cds-font-weight-medium)' : null)).text((d) => d.head || d.r[name]);
  const lw = d3.max(names.nodes(), (n) => n.getComputedTextLength()) + 10, vw = 54;
  const vs = bar.map((d) => +d.r[value]);
  const lo = Math.min(0, d3.min(vs)), hi = Math.max(0, d3.max(vs));
  const xs = d3.scaleLinear([lo, hi], [lw + (lo < 0 ? vw : 0), Math.max(lw + 60, W - vw)]);
  svg.append('g').selectAll('path').data(bar).join('path').attr('d', (d) => {
    const v = +d.r[value], a = xs(0), b = xs(v), t = d.y + 4, h = rh - 8, q = Math.min(4, Math.abs(b - a)), s = Math.sign(b - a) || 1;
    return `M${a},${t}H${b - s * q}Q${b},${t} ${b},${t + q}V${t + h - q}Q${b},${t + h} ${b - s * q},${t + h}H${a}Z`;
  }).style('fill', (d) => (signed ? (+d.r[value] < 0 ? BAD : dash.colors[0]) : color || dash.colors[0]));
  svg.append('line').attr('x1', xs(0)).attr('x2', xs(0)).attr('y1', 0).attr('y2', H).style('stroke', 'var(--cds-chart-axis)');
  const fmt = d3.format(f);
  svg.append('g').selectAll('text').data(bar).join('text').attr('class', 'val').attr('x', (d) => xs(+d.r[value]) + (+d.r[value] < 0 ? -6 : 6)).attr('y', (d) => d.y + rh / 2).attr('dy', '.32em').attr('text-anchor', (d) => (+d.r[value] < 0 ? 'end' : 'start')).text((d) => minus(fmt(+d.r[value])));
  const tip = tipFor(el);
  svg.append('g').selectAll('rect').data(bar).join('rect').attr('y', (d) => d.y).attr('width', W).attr('height', rh).attr('fill', 'transparent')
    .on('pointermove pointerdown', (ev, d) => { const [px] = d3.pointer(ev); tip.show([d.r[name], ...extra(d.r)], px, d.y); }).on('pointerleave', () => tip.hide());
}
function years(el, rows, {x, value, label, say = (r) => [`${r[x]}: ${minus(d3.format('+.1f')(+r[value]))}%`, `Close: ${d3.format(',.0f')(+r.close)}`]}) {
  const W = el.clientWidth, H = 260, m = {t: 10, r: 4, b: 24, l: 42};
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', label);
  const xs = d3.scaleBand(rows.map((r) => r[x]), [m.l, W - m.r]).padding(0.25), vs = rows.map((r) => +r[value]);
  const ys = d3.scaleLinear([Math.min(0, d3.min(vs)), d3.max(vs)], [H - m.b, m.t]).nice(5);
  svg.append('g').selectAll('line').data(ys.ticks(5)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', ys).attr('y2', ys).style('stroke', (d) => (d === 0 ? 'var(--cds-chart-axis)' : 'var(--cds-chart-grid)'));
  svg.append('g').selectAll('text').data(ys.ticks(5)).join('text').attr('x', m.l - 6).attr('y', ys).attr('dy', '.32em').attr('text-anchor', 'end').text((d) => minus(String(d)));
  svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (r) => xs(r[x])).attr('width', xs.bandwidth()).attr('rx', 2).attr('y', (r) => Math.min(ys(0), ys(+r[value]))).attr('height', (r) => Math.abs(ys(0) - ys(+r[value]))).style('fill', (r) => (+r[value] < 0 ? BAD : C[0]));
  const every = Math.ceil(rows.length / Math.max(2, Math.floor((W - 60) / 44))), n = rows.length - 1;
  svg.append('g').selectAll('text').data(rows.filter((r, i) => (n - i) % every === 0)).join('text').attr('x', (r) => xs(r[x]) + xs.bandwidth() / 2).attr('y', H - 6).attr('text-anchor', 'middle').text((r) => r[x]);
  const tip = tipFor(el);
  svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (r) => xs(r[x])).attr('width', xs.step()).attr('height', H).attr('fill', 'transparent')
    .on('pointermove pointerdown', (ev, r) => { const [px, py] = d3.pointer(ev); tip.show(say(r), px, py); }).on('pointerleave', () => tip.hide());
}
const chart = (name, id, fn) => dash.draw(name, (el) => { const d = ready(el, id); if (d && d.length && el.clientWidth) fn(el, d); });
const C = dash.colors, one = (key, name) => [{key, name, color: C[0]}];
const pct = (t, k) => (r) => [`${t}: ${minus(String(r[k]))}%`];
chart('c-growth', 'growthlong', (el, d) => lines(el, d, {x: 'year', series: one('gdp_growth', 'Growth'), label: 'Line chart of real GDP growth since 1961'}));
chart('c-cpi', 'macro', (el, d) => lines(el, d, {x: 'year', series: one('cpi', 'Inflation'), label: 'Line chart of inflation since 2000'}));
chart('c-invest', 'macro', (el, d) => lines(el, d, {x: 'year', series: one('investment', 'Investment'), label: 'Line chart of investment as a share of GDP'}));
chart('c-external', 'macro', (el, d) => lines(el, d, {x: 'year', series: [['exports', 'Exports'], ['imports', 'Imports'], ['remittances_pct_gdp', 'Remittances']].map(([key, name], i) => ({key, name, color: C[i]})), label: 'Line chart of exports, imports and remittances as shares of GDP'}));
const SEC = [['agriculture', 'Agriculture'], ['industry', 'Industry'], ['services', 'Services']].map(([key, name], i) => ({key, name, color: C[i]}));
chart('c-shares', 'macro', (el, d) => lines(el, d, {x: 'year', series: SEC, label: 'Line chart of sector shares of GDP'}));
chart('c-quarter', 'quarterly', (el, d) => lines(el, d, {x: 'quarter', series: SEC, label: 'Line chart of quarterly growth by sector'}));
chart('c-cpicat', 'cpicat', (el, d) => bars(el, d, {name: 'category', value: 'inflation', label: 'Bar chart of inflation by category', extra: pct('Inflation', 'inflation')}));
chart('c-sub', 'subsector', (el, d) => bars(el, d3.groups(d, (r) => r.sector).flatMap(([, v]) => d3.sort(v, (r) => -r.q1_fy27)), {name: 'subsector', value: 'q1_fy27', group: 'sector', signed: true, label: 'Bar chart of growth by subsector', extra: (r) => [`July to September 2026: ${minus(r.q1_fy27)}%`, `A year before: ${minus(r.q1_fy26)}%`]}));
chart('c-lsm', 'lsm', (el, d) => bars(el, d, {name: 'industry', value: 'points', f: '+.2f', signed: true, label: 'Bar chart of contributions to manufacturing growth', extra: (r) => [`${minus(r.points)} percentage points`]}));
chart('c-topexp', 'topexp', (el, d) => bars(el, d, {name: 'product', value: 'usd_m', f: ',.0f', label: 'Bar chart of the largest exports', extra: (r) => [`$${r.usd_m}m`, `Growth: ${minus(r.growth)}%`]}));

const first = (n, k) => (d) => d3.sort(d, (r) => -r[k]).slice(0, n);
const hbar = (name, id, key, value, title, pick = (d) => d, {pre = '', unit = '', more, ...o} = {}) => chart(name, id, (el, d) => bars(el, pick(d), {name: key, value, f: ',.0f', label: title,
  extra: (r) => [`${pre}${minus(d3.format(',.1f')(+r[value]))}${unit}`, ...(more ? [more(r)] : [])], ...o}));
const usd = {pre: '$', unit: 'm'}, rsbn = {pre: 'Rs ', unit: 'bn'}, pc = {f: '.1f', unit: '%'};
hbar('c-factory', 'factory', 'industry', 'loans_rs_bn', 'Bar chart of bank loans by manufacturing industry', first(15, 'loans_rs_bn'), rsbn);
hbar('c-margin', 'accounts2023', 'sector', 'margin_pct', 'Bar chart of profit margin by industry', (d) => d3.sort(d.filter((r) => num(r.margin_pct) !== null), (r) => -r.margin_pct), {...pc, signed: true});
hbar('c-buyers', 'countries', 'country', 'exports_fy24', 'Bar chart of the largest export markets', first(10, 'exports_fy24'), usd);
hbar('c-suppliers', 'countries', 'country', 'imports_fy24', 'Bar chart of the largest import suppliers', first(10, 'imports_fy24'), usd);
const groups = (flow) => (d) => d3.sort(d.filter((r) => r.flow === flow && r.level === 'group'), (r) => -r.fy24);
hbar('c-expgroups', 'products', 'name', 'fy24', 'Bar chart of exports by group', groups('Exports'), usd);
hbar('c-impgroups', 'products', 'name', 'fy24', 'Bar chart of imports by group', groups('Imports'), usd);
hbar('c-debt', 'debt', 'instrument', 'feb_2025', 'Bar chart of central government debt by instrument', first(7, 'feb_2025'), {...rsbn, more: (r) => `${r.share_pct}% of the total`});
hbar('c-loans', 'loans', 'industry', 'loans_rs_bn', 'Bar chart of bank loans by industry', first(12, 'loans_rs_bn'), {...rsbn, more: (r) => `${r.share_pct}% of the total`});
hbar('c-fdis', 'fdisector', 'sector', 'jul_feb_fy25', 'Bar chart of foreign direct investment by sector', first(10, 'jul_feb_fy25'), usd);
chart('c-margint', 'accounts', (el, d) => lines(el, d.filter((r) => r.sector === 'All sectors'), {x: 'year', series: one('margin_pct', 'Margin'), label: 'Line chart of profit margin of listed firms'}));
chart('c-tmonth', 'trademonth', (el, d) => lines(el, d, {x: 'month', series: [['exports', 'Exports'], ['imports', 'Imports']].map(([key, name], i) => ({key, name, color: C[i]})), f: ',.0f', unit: 'm', pre: '$', label: 'Line chart of monthly exports and imports'}));
const has = (k) => (d) => d.filter((r) => num(r[k]) !== null);
chart('c-inflm', 'monthly', (el, d) => lines(el, has('inflation')(d), {x: 'month', series: one('inflation', 'Inflation'), label: 'Line chart of monthly inflation'}));
chart('c-pkr', 'monthly', (el, d) => lines(el, has('pkr_per_usd')(d), {x: 'month', series: one('pkr_per_usd', 'US dollar'), pre: 'Rs ', unit: '', label: 'Line chart of the rupee exchange rate'}));
chart('c-reer', 'monthly', (el, d) => lines(el, has('real_exchange_rate')(d), {x: 'month', series: one('real_exchange_rate', 'Index'), unit: '', label: 'Line chart of the real exchange rate'}));
chart('c-rates', 'monthly', (el, d) => lines(el, d.filter((r) => num(r.policy_rate) !== null || num(r.kibor_1y) !== null), {x: 'month', series: [['policy_rate', 'Policy rate'], ['kibor_1y', 'One-year KIBOR']].map(([key, name], i) => ({key, name, color: C[i]})), label: 'Line chart of the policy rate and KIBOR'}));

// second batch
const set = (...p) => p.map(([key, name], i) => ({key, name, color: C[i]}));
const line = (name, id, x, series, label, o = {}) => chart(name, id, (el, d) => lines(el, d.filter((r) => series.some((s) => num(r[s.key]) !== null)), {x, series, label: `Line chart of ${label}`, ...o}));
const three = set(['pakistan', 'Pakistan'], ['india', 'India'], ['bangladesh', 'Bangladesh']);
line('c-neigh', 'neighbourcpi', 'year', three, 'inflation in Pakistan, India and Bangladesh');
line('c-neighfx', 'neighbourfx', 'year', three, 'currencies against the dollar', {unit: '', f: '.0f'});
line('c-coal', 'energy', 'year', set(['coal_output_mt', 'Produced'], ['coal_imports_mt', 'Imported']), 'coal output and imports', {unit: 'm tonnes'});
line('c-gas', 'energy', 'year', one('gas_output_bcm', 'Gas'), 'natural gas output', {unit: 'bn cubic metres'});
line('c-power', 'energy', 'year', one('electricity_twh', 'Electricity'), 'electricity generated', {unit: ' TWh', f: '.0f'});
const mk = (p) => set([p + 'united_states', 'United States'], [p + 'china', 'China'], [p + 'uae', 'United Arab Emirates']);
line('c-pexp', 'partners', 'year', mk('exp_'), 'export shares by market');
line('c-pimp', 'partners', 'year', mk('imp_'), 'import shares by supplier');
line('c-world', 'commodityindex', 'month', set(['crude_oil', 'Crude oil'], ['palm_oil', 'Palm oil'], ['cotton', 'Cotton']), 'world commodity prices', {unit: '', f: '.0f'});
line('c-ebank', 'ebanking', 'year', set(['atm_payments_m', 'Cash machines'], ['card_machine_payments_m', 'Card machines'], ['mobile_payments_m', 'Mobile phones']), 'electronic payments', {unit: 'm', f: ',.0f'});
line('c-eusers', 'ebanking', 'year', set(['internet_banking_users_m', 'Internet banking'], ['mobile_banking_users_m', 'Mobile banking']), 'online banking users', {unit: 'm'});
line('c-ninv', 'neighinvest', 'year', three, 'investment in Pakistan, India and Bangladesh');
hbar('c-jobsper', 'sectorsize', 'sector', 'per', 'Bar chart of jobs for each Rs 1 billion of output', (d) => d3.sort(d.filter((r) => num(r.jobs_m_2021) !== null).map((r) => ({...r, per: 1e6 * r.jobs_m_2021 / r.output_rs_bn})), (r) => -r.per), {more: (r) => `${r.jobs_m_2021}m jobs`});
for (const y of ['06', '16']) hbar(`c-sv${y}`, 'savings', 'kept_as', `rs_100_from_june_20${y}`, `Bar chart of what Rs 100 from June 20${y} is worth`, (d) => d, {pre: 'Rs ', more: (r) => `Before inflation: Rs ${d3.format(',')(+r[`before_inflation_20${y}`])}`});
hbar('c-jobs', 'sectorsize', 'sector', 'jobs_m_2021', 'Bar chart of jobs by sector', (d) => d3.sort(d.filter((r) => num(r.jobs_m_2021) !== null), (r) => -r.jobs_m_2021), {f: '.1f', unit: 'm'});
hbar('c-oldexp', 'oldtrade', 'group', 'y2001', 'Bar chart of exports in 2001', (d) => d.filter((r) => r.flow === 'Exports'), {...usd, more: (r) => `1995: $${d3.format(',.1f')(+r.y1995)}m`});
hbar('c-ds', 'debtservice', 'borrower', 'total', 'Bar chart of foreign debt payments', (d) => d3.sort(d.filter((r) => r.borrower !== 'Total'), (r) => -r.total), {...usd, more: (r) => `Of which interest: $${d3.format(',.1f')(+r.interest)}m`});
hbar('c-dep', 'deposits', 'holder', 'deposits_rs_bn', 'Bar chart of bank deposits by holder', (d) => d, {...rsbn, more: (r) => `${r.share_pct}% of deposits`});
const before = (r) => `A year earlier: $${d3.format(',.1f')(+r.jul_feb_fy24)}m`;
hbar('c-pbc', 'profitcountry', 'country', 'jul_feb_fy25', 'Bar chart of profits sent abroad by country', (d) => d, {...usd, more: before});
hbar('c-pbs', 'profitsector', 'sector', 'jul_feb_fy25', 'Bar chart of profits sent abroad by sector', (d) => d, {...usd, more: before});
hbar('c-adb', 'adb', 'country', 'value_usd_m', 'Bar chart of ADB-financed contracts by contractor country', first(10, 'value_usd_m'), {...usd, more: (r) => `Contracts: ${r.contracts}`});
hbar('c-survey', 'firmsurvey', 'answer', 'y2022', 'Bar chart of answers from firms', (d) => d, {...pc, more: (r) => `2013: ${r.y2013}%`});
line('c-extusd', 'externaldebt', 'year', one('debt_usd_bn', 'Foreign debt'), 'foreign debt in dollars', {pre: '$', unit: 'bn'});
// sentences: {name:format} is a figure, {name} is text
const figs = () => { const s = dash.data('figures'), o = {}; if (s.status === 'ok') for (const r of s.data || []) o[r.id] = r.value; const u = dash.data('updated'); if (u.status === 'ok' && u.data?.[0]) o.checked = u.data[0].checked; return o; };
const fill = (t, F) => t.replace(/\{([\w.]+)(?::([^}]+))?\}/g, (all, k, f) => (F[k] === undefined || F[k] === null || Number.isNaN(F[k]) ? '—' : f ? minus(d3.format(f.replace(/d$/, 'd'))(+F[k])) : F[k]));
const OPS = {'>=': (a, b) => a >= b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '<': (a, b) => a < b};
const holds = (test, F) => !test || test.split('&').every((t) => { const m = t.trim().match(/^(\w+)(>=|<=|>|<)([\w.]+)(?:\*([\d.]+))?$/); const v = (x) => (x in F ? F[x] : +x); return !!m && m[1] in F && OPS[m[2]](v(m[1]), v(m[3]) * +(m[4] || 1)); });
const sentences = (id) => { const s = dash.data(id), F = figs(); return s.status !== 'ok' || !Object.keys(F).length ? null : {F, rows: s.data.filter((r) => holds(r.when, F))}; };
dash.draw('fig', (el) => { el.textContent = fill(el.dataset.text, figs()); });
const reading = () => { const s = sentences('homereading'); if (!s) return null; const seen = new Set(); return {F: s.F, rows: s.rows.filter((r) => !seen.has(r.area) && seen.add(r.area))}; };
dash.draw('overall', (el) => { const s = reading(); if (s) el.textContent = fill(s.rows.find((r) => r.area === 'Overall')?.text || '', s.F); });
dash.draw('tally', (el) => { const s = reading(); if (!s) return; const n = (k) => s.rows.filter((r) => r.status === k).length; el.textContent = `Of ${s.rows.length - 1} areas, ${n('Good')} good, ${n('Watch')} to watch, ${n('Problem')} a problem.`; });
dash.draw('reading', (el) => { const s = reading(); if (!s) return;
  d3.select(el).selectAll('div').data(s.rows.filter((r) => r.area !== 'Overall'), (r) => r.area).join((e) => { const d = e.append('div'); const t = d.append('h3'); t.append('b'); t.append('span'); d.append('p'); return d; })
    .each(function (r) { const d = d3.select(this); d.select('b').text(r.area); d.select('h3 span').attr('data-s', r.status).text(r.status); d.select('p').text(fill(r.text, s.F)); }); });
dash.draw('advice', (el) => { const s = sentences('homeadvice'); if (!s) return;
  d3.select(el).selectAll('li').data(s.rows.filter((r) => r.group === el.dataset.group), (r) => r.action).join((e) => { const d = e.append('li'); d.append('b'); d.append('span'); return d; })
    .each(function (r) { d3.select(this).select('b').text(r.action); d3.select(this).select('span').text(fill(r.why, s.F)); }); });

// budget
hbar('c-bnow', 'budgetnow', 'part', 'share', 'Bar chart of the latest federal budget', (d) => d, {f: '.1f', pre: 'Rs ', unit: ' of every Rs 100', more: (r) => `Rs ${d3.format(',.0f')(r.amount)}bn`});
line('c-bshare', 'budgetshare', 'year', set(['interest', 'Interest'], ['defence', 'Defence'], ['development', 'Development']), 'shares of the federal budget');
line('c-btax', 'budgetshare', 'year', set(['tax_target', 'Target'], ['collected', 'Collected']), 'tax target and tax collected', {f: ',.0f', pre: 'Rs ', unit: 'bn'});
line('c-bgdp', 'fiscalgdp', 'year', set(['revenue', 'Revenue'], ['spending', 'Spending']), 'government revenue and spending');
chart('c-bdefy', 'fiscalgdp', (el, d) => years(el, d, {x: 'year', value: 'deficit', label: 'Column chart of the budget deficit', say: (r) => [`${r.year}: ${r.deficit.toFixed(1)}% of GDP`]}));
line('c-bint', 'fiscalgdp', 'year', one('interest', 'Interest'), 'interest as a share of revenue', {pre: 'Rs ', unit: '', f: '.0f'});
const since = (y) => (d) => d.filter((r) => +r.year >= y), yline = (name, id, y, series, label, o) => chart(name, id, (el, d) => lines(el, since(y)(d).filter((r) => series.some((s) => num(r[s.key]) !== null)), {x: 'year', series, label: `Line chart of ${label}`, ...o}));
yline('c-bsoc', 'moneyyearly', 2000, set(['education', 'Education'], ['health', 'Health'], ['military', 'Defence']), 'spending on education, health and defence');
let picked = {a: 'FY09', b: null};
const planYear = (w, d) => picked[w] || d.at(-1).year;
dash.draw('yearpick', (el) => { const s = dash.data('budgetplan'); if (s.status !== 'ok' || !s.data.length) return; const w = el.dataset.which;
  d3.select(el).selectAll('option').data(s.data, (r) => r.year).join('option').attr('value', (r) => r.year).text((r) => r.year); el.value = planYear(w, s.data);
  el.onchange = () => { picked[w] = el.value; dash.draw('yearhead'); dash.draw('t-bcomp'); }; });
dash.draw('yearhead', (el) => { const s = dash.data('budgetplan'); if (s.status === 'ok' && s.data.length) el.textContent = planYear(el.dataset.which, s.data) + ', Rs bn'; });
dash.draw('t-bcomp', (el) => {
  const s = dash.data('budgetplan'), mac = dash.data('macro'), imf = dash.data('imf'); if (![s, mac, imf].every((x) => x.status === 'ok')) return;
  const d = s.data, A = d.find((r) => r.year === planYear('a', d)), B = d.find((r) => r.year === planYear('b', d)), cpi = (y) => num(mac.data.find((r) => +r.year === y)?.cpi) ?? num(imf.data.find((r) => +r.year === y)?.inflation);
  let f = 1; const [y0, y1] = [FY(A.year), FY(B.year)], lo = Math.min(y0, y1), hi = Math.max(y0, y1); for (let y = lo + 1; y <= hi; y++) { const c = cpi(y); f = c === null || f === null ? null : f * (1 + c / 100); } if (f && y1 < y0) f = 1 / f;
  const F = (x, p) => (x === null ? '' : minus(d3.format(p)(x)));
  const rows = [['total', 'Whole budget'], ...PARTS, ['tax_target', 'Tax target'], ['provinces_share', 'Provinces’ share of taxes']].map(([k, n]) => { const a = num(A[k]), b = num(B[k]), part = !['tax_target', 'provinces_share'].includes(k);
    return [n, F(a, ',.0f'), F(b, ',.0f'), part ? F(share(a, A.total), '.0f') : '', part ? F(share(b, B.total), '.0f') : '', a && b && f ? F(100 * (b / a / f - 1), '+,.0f') : '']; });
  d3.select(el).selectAll('tr').data(rows, (r) => r[0]).join('tr').selectAll('td').data((r) => r).join('td').text((x) => x);
});
// monetary policy
line('c-mreal', 'realrate', 'month', one('real', 'Rate less inflation'), 'the policy rate less inflation', {unit: ' points'});
hbar('c-mmkt', 'moneymarket', 'instrument', 'rate', 'Bar chart of interest rates now', (d) => d, {f: '.2f', unit: '%', more: (r) => `Read on ${day(r.as_of)}`});
yline('c-mm2', 'moneyyearly', 1970, one('money_growth', 'Money supply'), 'growth of the money supply');
yline('c-mdepth', 'moneyyearly', 1970, set(['broad_money', 'Money supply'], ['government_credit', 'Government'], ['private_credit', 'Private business']), 'money and credit as shares of GDP');
line('c-mmargin', 'bankmargin', 'month', set(['lending', 'Loans'], ['deposit', 'Deposits']), 'bank lending and deposit rates');
line('c-mnpl', 'moneyyearly', 'year', one('bad_loans', 'Bad loans'), 'bad loans');
line('c-mres', 'moneyyearly', 'year', one('reserve_months', 'Reserves'), 'reserves in months of imports', {unit: ' months'});
// World Bank series
const wbk = {pre: '$', unit: 'bn'}, wcol = (name, key, label, say) => chart(name, 'worldmore', (el, d) => years(el, has(key)(d), {x: 'year', value: key, label, say: (r) => [`${r.year}: ${say(+r[key])}`]}));
const bn = (v) => `${v < 0 ? '−' : ''}$${Math.abs(v).toFixed(1)}bn`, pp = (v) => minus(v.toFixed(1)) + '%';
line('c-wfdi', 'worldmore', 'year', one('fdi_usd_bn', 'Investment'), 'foreign direct investment', wbk);
wcol('c-wshares', 'shares_usd_bn', 'Column chart of foreign money in shares', bn);
wcol('c-wca', 'current_account_usd_bn', 'Column chart of the current account', bn);
wcol('c-wfac', 'factory_growth', 'Column chart of factory output growth', pp);
wcol('c-windex', 'index_change', 'Column chart of the yearly change in share prices', pp);
line('c-wmcap', 'worldmore', 'year', one('market_value_pct', 'Market value'), 'stock market value');
line('c-wnet', 'worldmore', 'year', one('internet', 'Internet users'), 'internet users');
line('c-wmob', 'worldmore', 'year', one('mobile', 'Subscriptions'), 'mobile phone subscriptions', {unit: '', f: '.0f'});
line('c-wit', 'worldmore', 'year', one('it_exports_usd_bn', 'Earnings'), 'earnings from computer and information services', wbk);

// tables
const table = (name, id, key, cols, pick = (d) => d) => dash.draw(name, (el) => {
  const s = dash.data(id);
  if (s.status === 'loading') return;
  const rows = s.status === 'ok' ? pick(s.data || []) : [];
  d3.select(el).selectAll('tr').data(rows, (r) => r[key]).join('tr').attr('data-key', (r) => r[key]).order().selectAll('td').data((r) => cols.map(([k, f]) => {
    const v = r[k]; return v === null || v === undefined || v === '' ? '' : f ? minus(d3.format(f)(+v)) : v;
  })).join('td').text((d) => d);
});
const back = (d) => [...d].reverse(), n0 = (k) => [k, ',.0f'];
table('t-imf', 'imf', 'year', [['year'], ['growth', '.1f'], ['inflation', '.1f'], ['current_account', '+.1f'], ['unemployment', '.1f']], (d) => { const y = new Date().getFullYear(); return d.filter((r) => +r.year >= y - 1 && +r.year <= y + 3); });
table('t-bplan', 'budgetplan', 'year', [['year'], ...'total running interest defence pensions subsidies grants civil_government development tax_target provinces_share'.split(' ').map(n0)], back);
table('t-bact', 'budgetactual', 'year', [['year'], ...'revenue tax_revenue spending interest defence development balance'.split(' ').map(n0)], back);
table('t-mdec', 'ratedecisions', 'date', [['date'], ['rate', '.1f']], (d) => back(d).map((r) => ({...r, date: day(r.date)})));
table('t-src', 'sources', 'data', [['data'], ['tab'], ['publisher'], ['updates'], ['to']], (d) => d.map((r) => { const m = /^@(\w+)\.(\w+)$/.exec(r.to || ''); const s = m && dash.data(m[1]); return m ? {...r, to: s.status === 'ok' ? String(s.data.at(-1)?.[m[2]] ?? '') : ''} : r; }));
table('t-kpis', 'kpis', 'indicator', [['indicator'], ['period'], ['unit'], ['value', ',~f'], ['previous', ',~f'], ['compared_with']]);
table('t-sub', 'subsector', 'subsector', [['subsector'], ['sector'], ['q1_fy26', '.2f'], ['q2_fy26', '.2f'], ['q3_fy26', '.2f'], ['q1_fy27', '.2f']]);
table('t-textile', 'textile', 'product', [['product'], ['fy27_usd_m', ',.1f'], ['fy26_usd_m', ',.1f'], ['growth', '+.1f']]);
table('t-accounts', 'accounts2023', 'sector', [['sector'], ['firms'], ['sales_rs_bn', ',.0f'], ['profit_rs_bn', ',.1f'], ['margin_pct', '.1f'], ['interest_cover', '.1f'], ['debt_to_equity', '.2f']]);
table('t-countries', 'countries', 'country', [['country'], ['exports_fy24', ',.1f'], ['imports_fy24', ',.1f'], ['balance_fy24', '+,.1f']]);
table('t-fsa', 'firmaccounts', 'company', [['company'], ['sector'], ['sales_2023', ',.1f'], ['sales_2022', ',.1f'], ['profit_2023', ',.1f'], ['margin_pct', ',.1f'], ['equity', ',.1f'], ['debt', ',.1f']]);
table('t-size', 'sectorsize', 'sector', [['sector'], ['output_rs_bn', ',.0f'], ['share_2022', '.1f'], ['share_2000', '.1f'], ['growth_2000_2022', '+.1f']]);
table('t-items', 'factoryitems', 'item', [['item'], ['group'], ['weight', '.2f'], ['jul_jan_fy25', '+.1f'], ['jul_jan_fy24', '+.1f']], (d) => d.filter((r) => r.level === 'item' || !d.some((o) => o.level === 'item' && o.group === r.group)));
table('t-bop', 'bop', 'item', [['item'], ['fy23', ',.0f'], ['fy24', ',.0f'], ['jul_feb_fy24', ',.0f'], ['jul_feb_fy25', ',.0f']], (d) => d.filter((r) => !r.item.startsWith('Foreign direct')));
table('t-services', 'services', 'service', [['service'], ['exports', ',.1f'], ['imports', ',.1f'], ['balance', '+,.1f']]);
table('t-rates2', 'bankrates', 'lender', [['lender'], ['lending', '.2f'], ['deposit', '.2f']]);
table('t-people', 'people', 'measure', [['measure'], ['unit'], ['first_year', 'd'], ['first_value', '.1f'], ['latest_year', 'd'], ['latest_value', '.1f']]);
table('t-hdi', 'humandev', 'country', [['country'], ['world_rank', 'd'], ['hdi', '.3f'], ['life_expectancy', '.1f'], ['expected_schooling', '.1f'], ['mean_schooling', '.1f'], ['income_per_person', ',.0f']]);
table('t-more', 'moremeasures', 'measure', [['measure'], ['unit'], ['first_year', 'd'], ['first_value', ',.1f'], ['latest_year', 'd'], ['latest_value', ',.1f']]);
// tabs
const go = (id) => {
  if (!document.getElementById(id)?.classList.contains('pk-tab')) return;
  document.querySelectorAll('.pk-tab').forEach((s) => { s.hidden = s.id !== id; });
  document.querySelectorAll('.pk-tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === id)));
};
document.querySelectorAll('.pk-tabs button').forEach((b) => b.addEventListener('click', () => { go(b.dataset.tab); dash.setLink(b.dataset.tab); }));
if (location.hash.length > 1) go(location.hash.slice(1));
let was = null;
addEventListener('beforeprint', () => { was ??= [...document.querySelectorAll('.pk-tab')].map((s) => [s, s.hidden]); was.forEach(([s]) => { s.hidden = false; }); });
addEventListener('afterprint', () => { (was || []).forEach(([s, h]) => { s.hidden = h; }); was = null; });
