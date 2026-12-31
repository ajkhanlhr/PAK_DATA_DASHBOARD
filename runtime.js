// Loads the CSV files in data/ and gives page.js the small set of functions it draws with.
(async () => {
  const get = async (f, kind) => { const r = await fetch('data/' + f, {cache: 'no-cache'}); if (!r.ok) throw new Error(f + ': ' + r.status); return r[kind](); };
  const store = {}, calcs = {}, done = {}, draws = {};
  try {
    const files = await get('files.json', 'json');
    await Promise.all(Object.entries(files).map(async ([id, name]) => {
      try { store[id] = {status: 'ok', data: d3.csvParse((await get(name + '.csv', 'text')).trim(), (r) => { for (const k in r) if (r[k] === '') r[k] = null; return r; })}; }
      catch (e) { store[id] = {status: 'error', data: []}; console.error(e); }
    }));
    try { store.updated = {status: 'ok', data: [await get('last_update.json', 'json')]}; } catch { store.updated = {status: 'ok', data: []}; }
  } catch (e) { document.getElementById('dash-root').insertAdjacentHTML('afterbegin', '<p role="alert">The figures could not be loaded. Please refresh the page.</p>'); throw e; }
  const dash = window.dash = {
    colors: ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)'],
    calc(id, o) { calcs[id] = o; },
    data(id) {
      if (store[id]) return store[id];
      if (done[id]) return done[id];
      const c = calcs[id]; if (!c) return {status: 'missing', data: []};
      const parts = c.inputs.map((i) => dash.data(i));
      if (parts.some((p) => p.status !== 'ok')) return {status: 'error', data: []};
      return (done[id] = {status: 'ok', data: c.fn(...parts.map((p) => p.data))});
    },
    draw(name, fn) {
      if (fn) draws[name] = fn;
      document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => { if (!el.closest('[hidden]')) { try { draws[name](el); } catch (e) { console.error(name, e); } } });
    },
    setLink(tab) { history.replaceState(null, '', '#' + tab); all(); scrollTo(0, 0); },
  };
  const all = () => { for (const n in draws) dash.draw(n); };
  const s = document.createElement('script'); s.src = 'page.js'; s.onload = () => { all(); document.querySelector('.pk-tabs [aria-selected=true]')?.scrollIntoView({block: 'nearest', inline: 'center'}); };
  document.body.append(s);
  let w = innerWidth, t; addEventListener('resize', () => { if (innerWidth === w) return; w = innerWidth; clearTimeout(t); t = setTimeout(all, 150); });
  addEventListener('beforeprint', all);
})();
