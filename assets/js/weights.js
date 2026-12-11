/* Weights: adjust how much each rating component counts, preview the effect, save for everyone (admins) */
(function () {
  if (!window.Engine || !Engine.setWeights) { const m = document.getElementById('w-info'); if (m) m.textContent = 'This page needs the latest version of the site. Press Ctrl + Shift + R (Cmd + Shift + R on a Mac) to reload it.'; return; }
  const { el, fmt, sgn, teamChip, COLORS, hbars } = UI;
  UI.nav('weights.html');
  const $ = (id) => document.getElementById(id);
  const V3 = Engine.V3, L = (k) => V3.labels[k];
  const GROUPS = [
    ['Squad batting', V3.bat, 'Projected from each squad\'s top 7 batters.'],
    ['Squad bowling', V3.bowl, 'Projected from each squad\'s top 6 bowlers.'],
    ['IPL record 2024–26', V3.rec, 'Counts in proportion to how much of last season\'s side is still there.'],
    ['Combination', ['continuity'], 'Share of 2026 balls faced and bowled by players still in the squad.'],
  ];
  const PRESETS = [
    ['Your Sheet weights', () => Object.assign({}, Engine.DEFAULTS)],
    ['Squad only (ignore past results)', () => Object.assign({}, Engine.DEFAULTS, { h_win_pct: 0, h_run_diff: 0, h_close_win: 0, continuity: 0 })],
    ['Batting-first (best back-test fit)', () => { const w = Object.assign({}, Engine.DEFAULTS); V3.bat.forEach((k) => { w[k] = Math.round(w[k] * 1.4); }); V3.bowl.forEach((k) => { w[k] = Math.round(w[k] * 0.8); }); return w; }],
    ['Equal weights', () => Object.fromEntries(Object.keys(Engine.DEFAULTS).map((k) => [k, 5]))],
  ];
  let draft = Engine.weights(), ss = Store.status();
  const canSave = () => ss.mode === 'local' || (ss.user && ss.admin);
  const same = (a, b) => Object.keys(a).every((k) => +a[k] === +b[k]);
  const total = (w) => Object.values(w).reduce((a, x) => a + +x, 0);
  const msg = (t, c) => { const m = $('w-msg'); m.textContent = t; m.className = 'msg ' + (c || ''); m.hidden = !t; };

  let refs = [];
  function sliders() {
    const box = $('w-groups'); box.replaceChildren(); refs = [];
    GROUPS.forEach(([name, keys, note]) => {
      const pill = el('span', { class: 'pill' });
      const card = el('div', { class: 'card' }, el('div', { class: 'wg-h' }, el('h3', { style: { margin: 0 } }, name), pill), el('p', { class: 'small muted', style: { margin: '2px 0 10px' } }, note));
      refs.push({ pill, keys });
      keys.forEach((k) => {
        const val = el('span', { class: 'wv' }, String(draft[k])), share = el('span', { class: 'small muted', style: { width: '44px', textAlign: 'right' } });
        const row = el('div', { class: 'wrow' });
        const input = el('input', { type: 'range', min: '0', max: '20', step: '1', value: String(draft[k]), 'aria-label': L(k), oninput: (e) => { draft[k] = +e.target.value; val.textContent = draft[k]; shares(); schedule(); } });
        row.append(el('label', {}, L(k)), input, val, share); card.appendChild(row);
        refs.push({ k, share, row });
      });
      box.appendChild(card);
    });
    shares();
  }
  // update the share and group numbers in place (rebuilding would interrupt a slider being dragged)
  function shares() {
    const T = total(draft) || 1, saved = Engine.weights();
    refs.forEach((r) => {
      if (r.pill) { const g = r.keys.reduce((a, k) => a + +draft[k], 0); r.pill.textContent = `${g} pts · ${fmt(100 * g / T, 0)}% of total`; }
      else { r.share.textContent = `${fmt(100 * draft[r.k] / T, 0)}%`; r.row.className = 'wrow' + (+draft[r.k] !== +saved[r.k] ? ' changed' : ''); }
    });
  }
  let timer;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(preview, 120); };

  function preview() {
    const sales = Store.all(), now = Engine.ratingsWith(sales, Engine.weights()), next = Engine.ratingsWith(sales, draft);
    const nowBy = Object.fromEntries(now.map((r) => [r.team, r]));
    const dirty = !same(draft, Engine.weights());
    $('w-state').textContent = dirty ? 'Preview of your unsaved changes. Saved ratings are in grey.' : 'These are the saved weights. Move a slider to preview a change.';
    hbars($('w-chart'), next.map((r) => {
      const o = nowBy[r.team], d = r.overall - o.overall, mv = o.rank - r.rank;
      return { label: `${r.rank}. ${r.team}`, value: r.overall, color: COLORS[r.team], mark: dirty ? o.overall : null,
        extra: dirty && Math.abs(d) >= 0.05 ? `(${sgn(d)}${mv ? `, ${mv > 0 ? '▲' : '▼'}${Math.abs(mv)}` : ''})` : '', extraClass: d > 0 ? 'up' : 'dn',
        lines: [`Saved weights: ${fmt(o.overall)} (rank ${o.rank})`, `Batting ${fmt(r.batting)} · Bowling ${fmt(r.bowling)} · IPL record ${fmt(r.record)}`] };
    }), { aria: 'Team ratings under the weights being edited', right: 110 });
    const tb = document.querySelector('#w-table tbody'); tb.replaceChildren();
    next.forEach((r) => {
      const o = nowBy[r.team], d = r.overall - o.overall, mv = o.rank - r.rank;
      tb.appendChild(el('tr', {}, el('td', {}, r.rank), el('td', {}, teamChip(r.team, true)), el('td', { class: 'n' }, fmt(o.overall)), el('td', { class: 'n', style: { fontWeight: 700 } }, fmt(r.overall)),
        el('td', { class: 'n ' + (d > 0.05 ? 'up' : d < -0.05 ? 'dn' : 'muted') }, Math.abs(d) < 0.05 ? '–' : sgn(d)), el('td', { class: 'n ' + (mv > 0 ? 'up' : mv < 0 ? 'dn' : 'muted') }, mv ? `${mv > 0 ? '▲' : '▼'} ${Math.abs(mv)}` : '–')));
    });
    $('w-save').disabled = !dirty || !canSave(); $('w-undo').disabled = !dirty;
  }

  function header() {
    const info = Store.weightsInfo(), cur = Engine.weights(), isDef = same(cur, Engine.DEFAULTS);
    $('w-info').replaceChildren(...[
      el('b', {}, isDef ? 'Using your Team ratings Sheet weights.' : 'Using custom weights.'),
      info && info.at ? el('span', { class: 'muted' }, ` Last saved ${new Date(info.at).toLocaleString()}.`) : null,
      el('div', { class: 'small muted', style: { marginTop: '4px' } }, ss.mode === 'shared' ? 'Saved weights apply on every approved screen at once.' : 'Saved weights apply in this browser (set up Firebase to share them).')].filter(Boolean));
    const g = $('w-gate'); g.replaceChildren();
    if (ss.mode === 'shared' && !(ss.user && ss.admin)) {
      g.appendChild(el('div', { class: 'small' }, ss.user ? 'This account cannot save weights: you can preview but not save.' : 'You can preview any weights. Admins sign in to save them. ',
        ss.user ? null : el('button', { class: 'btn ghost', type: 'button', onclick: async () => { const r = await Store.signIn(); if (!r.ok) msg(r.error, 'bad'); } }, 'Sign in with Google')));
    }
    $('w-presets').replaceChildren(...PRESETS.map(([name, fn]) => el('button', { class: 'chip', type: 'button', onclick: () => { draft = fn(); sliders(); preview(); } }, name)));
  }

  $('w-save').onclick = async () => {
    $('w-save').disabled = true; msg('Saving…', 'muted');
    const r = same(draft, Engine.DEFAULTS) ? await Store.resetWeights() : await Store.saveWeights(draft);
    msg(r.ok ? `Saved. ${ss.mode === 'shared' ? 'Every approved screen now uses these weights.' : 'All pages in this browser now use these weights.'}` : r.error, r.ok ? 'ok' : 'bad');
    if (r.ok) draft = Engine.weights();
    render();
  };
  $('w-undo').onclick = () => { draft = Engine.weights(); msg(''); render(); };

  function render() { header(); sliders(); preview(); }
  render();
  let lastSaved = JSON.stringify(Engine.weights());
  // someone saved new weights (or sales changed): keep the user's unsaved edits, refresh everything else
  Store.onChange(() => { const nowW = JSON.stringify(Engine.weights()); if (nowW !== lastSaved) { if (same(draft, JSON.parse(lastSaved))) draft = Engine.weights(); lastSaved = nowW; msg('Weights were just updated.', 'muted'); } render(); });
  Store.onStatus((s) => { ss = s; header(); preview(); });
  let t; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(preview, 200); });
})();
