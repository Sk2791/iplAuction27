/* Team analysis: editable XII, combination, performance and best buys for one team */
(function () {
  const { el, fmt, sgn, badge, profile, COLORS, hbars, num, params } = UI;
  UI.nav('team.html');
  const $ = (id) => document.getElementById(id);
  const V3 = Engine.V3, L = (k) => V3.labels[k];
  let team = (params().team || '').toUpperCase();
  const F = { role: '', afford: false, bench: false, sort: 'gap' };
  $('role').onchange = (e) => { F.role = e.target.value; buys(); };
  $('afford').onchange = (e) => { F.afford = e.target.checked; buys(); };
  $('bench').onchange = (e) => { F.bench = e.target.checked; buys(); };
  $('buy-sort').onchange = (e) => { F.sort = e.target.value; buys(); };
  let st, view, r, rSaved, ro, lu, ss = Store.status();
  let draft = null, selected = null;   // draft: names in the XII being edited (null = not editing)
  const canSave = () => ss.mode === 'local' || (ss.user && ss.admin);
  const xiNames = (lineup) => lineup.xii.map((p) => p.player);
  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  const msg = (t, c) => { const m = $('xi-msg'); m.textContent = t; m.className = 'msg ' + (c || ''); m.hidden = !t; };

  // ---------- header ----------
  function head() {
    $('team-chips').replaceChildren(...st.board.slice().sort((a, b) => a.team.localeCompare(b.team)).map((t) => el('a', { class: 'chip' + (t.team === team ? ' on' : ''), href: `team.html?team=${t.team}` }, el('i', { style: { background: COLORS[t.team] } }), t.team, el('span', { class: 'n' }, fmt(t.overall)))));
    $('thead').replaceChildren(el('div', { class: 'thead' },
      el('span', { class: 'swatch', style: { background: COLORS[team] } }),
      el('div', {}, el('h1', {}, r.name), el('div', { class: 'muted' }, `Rank ${r.rank} of 10 · batting ${fmt(r.batting)} · bowling ${fmt(r.bowling)} · IPL record ${fmt(r.record)}`, draft ? el('span', { class: 'warn' }, ' · preview of your XII changes') : null)),
      el('div', { class: 'big' }, fmt(r.overall), el('div', { class: 'small ' + (r.change > 0 ? 'up' : r.change < 0 ? 'dn' : 'muted') }, r.change ? `${sgn(r.change)} in the auction` : 'no change from the auction yet'))));
    const f = (lab, val) => el('div', {}, lab, el('b', {}, val));
    $('facts').replaceChildren(f('Purse left', `₹${fmt(r.purse_left, 2)} cr`), f('Squad slots left', `${r.slots_left} of ${r.slots0}`), f('Overseas slots left', `${r.os_left} of ${r.os0}`),
      f('Bought so far', `${r.bought} · ₹${fmt(r.spent, 2)} cr`), f("Last season's side kept", `${r.continuity}%`), f('Can spend on one player', `₹${fmt(Math.max(0, r.room), 2)} cr`));
  }

  // ---------- XII editor ----------
  const ROLE = { 'Top order': 'Top order', 'Middle order': 'Middle order', Finisher: 'Finishers' };
  const groupOf = (p, bats) => (Engine.isB(p) && !bats.has(p.player) ? 'Bowlers' : ROLE[p.bat_role] || 'Bowlers');
  let COUNTS = null;   // {bats:Set, bowls:Set} for the XII on screen: who the rating's batting and bowling numbers use
  function chip(p, inXII) {
    const c = el('div', { class: 'pchip' + (selected === p.player ? ' sel' : ''), draggable: 'true', 'data-name': p.player, title: inXII ? 'Drag to the bench, or tap and then tap a bench player to swap' : 'Drag into the XII, or tap and then tap an XII player to swap' },
      el('div', {}, el('div', { class: 'nm' }, p.player, p.overseas ? ' ✈' : '', Engine.CAPTAINS.has(p.player) ? ' ★' : '', p.src === 'Auction' ? el('span', { class: 'tag', style: { marginLeft: '6px' } }, 'new') : null),
        el('div', { class: 'meta' }, profile(p) || p.spec || '—', p.price != null ? ` · ₹${fmt(p.price, 2)} cr` : '',
          inXII && COUNTS ? el('span', { class: 'counts' }, [COUNTS.bats.has(p.player) ? 'bats' : '', COUNTS.bowls.has(p.player) ? 'bowls' : ''].filter(Boolean).join(' + ') || 'not in either count') : null)),
      badge(p.rating, `Batting index ${p.bat_idx == null ? '–' : p.bat_idx} · Bowling index ${p.bowl_idx == null ? '–' : p.bowl_idx}`),
      el('button', { class: 'mv', type: 'button', title: inXII ? 'Move to the bench' : 'Add to the XII', onclick: (e) => { e.stopPropagation(); inXII ? move(p.player, 'bench') : move(p.player, 'xii'); } }, inXII ? '×' : '+'));
    c.addEventListener('click', () => tap(p.player));
    c.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', p.player); e.dataTransfer.effectAllowed = 'move'; c.classList.add('dragging'); });
    c.addEventListener('dragend', () => c.classList.remove('dragging'));
    c.addEventListener('dragover', (e) => e.preventDefault());
    c.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); const from = e.dataTransfer.getData('text/plain'); if (from && from !== p.player) swap(from, p.player); });
    return c;
  }
  const current = () => (draft ? draft.slice() : xiNames(lu));
  function check(next) {
    const by = new Map(ro.map((p) => [p.player, p]));
    if (next.length > 12) return 'The XII already has 12 players: move one to the bench first, or swap.';
    if (next.filter((n) => (by.get(n) || {}).overseas).length > 4) return 'That would make 5 overseas players: only 4 can play.';
    return '';
  }
  function apply(next) {
    const err = check(next); if (err) { msg(err, 'bad'); return; }
    msg(''); selected = null;
    draft = sameSet(next, xiNames(st.lineups[team])) ? null : next;
    render();
  }
  function move(name, zone) {
    const cur = current();
    if (zone === 'bench') apply(cur.filter((n) => n !== name));
    else if (!cur.includes(name)) apply(cur.concat([name]));
  }
  function swap(a, b) {
    const cur = current(), ia = cur.includes(a), ib = cur.includes(b);
    if (ia === ib) { selected = null; render(); return; }   // both in the same list: nothing to swap
    const out = ia ? a : b, inn = ia ? b : a;
    apply(cur.map((n) => (n === out ? inn : n)));
  }
  function tap(name) {
    if (!selected) { selected = name; xiEditor(); return; }
    if (selected === name) { selected = null; xiEditor(); return; }
    swap(selected, name);
  }
  ['xi-list', 'bench-list'].forEach((id) => {
    const z = $(id);
    z.addEventListener('dragover', (e) => { e.preventDefault(); z.classList.add('over'); });
    z.addEventListener('dragleave', () => z.classList.remove('over'));
    z.addEventListener('drop', (e) => { e.preventDefault(); z.classList.remove('over'); const n = e.dataTransfer.getData('text/plain'); if (n) move(n, z.dataset.zone); });
  });

  function xiEditor() {
    const names = current(), by = new Map(ro.map((p) => [p.player, p])), xii = names.map((n) => by.get(n)).filter(Boolean);
    const bats = new Set(lu.bats.map((p) => p.player)), os = xii.filter((p) => p.overseas).length;
    COUNTS = { bats, bowls: new Set(lu.bowls.map((p) => p.player)) };
    $('xi-count').textContent = `${xii.length}/12 players · ${os}/4 overseas`;
    $('xi-count').className = 'pill' + (xii.length < 12 ? ' warn' : '');
    const saved = Store.lineup(team), autoNow = !lu.custom;
    const bar = $('xi-bar'); bar.replaceChildren();
    const info = el('div', { style: { flex: '1 1 260px' } });
    if (draft) {
      const d = r.overall - rSaved.overall, mv = rSaved.rank - r.rank;
      info.append(el('div', {}, 'With your changes: rating ', el('b', {}, fmt(r.overall)), ' ', el('span', { class: 'delta ' + (d > 0.05 ? 'up' : d < -0.05 ? 'dn' : 'muted') }, Math.abs(d) < 0.05 ? '(no change)' : `(${sgn(d)})`), `, rank ${r.rank}`, mv ? el('span', { class: mv > 0 ? 'up' : 'dn' }, ` ${mv > 0 ? '▲' : '▼'}${Math.abs(mv)}`) : null),
        el('div', { class: 'small muted' }, ss.mode === 'shared' ? (canSave() ? 'Save to use this XII on every page, for every approved viewer.' : 'Preview only: an admin account is needed to save an XII.') : 'Save to use this XII on every page in this browser.'));
    } else {
      info.append(el('div', {}, el('b', {}, autoNow ? 'Automatic pick' : 'Custom XII'), autoNow ? ': the 12 who played most, plus any buy who improves the side.' : saved && saved.at ? `, saved ${new Date(saved.at).toLocaleString()}. Players bought after that are added if they improve the side.` : '.'),
        el('div', { class: 'small muted' }, 'Drag players or tap two to swap; the rating updates as you go.'));
    }
    bar.append(info);
    if (draft) {
      bar.append(el('button', { class: 'btn', type: 'button', disabled: canSave() && names.length >= 1 ? null : 'disabled', onclick: save }, 'Save this XII'),
        el('button', { class: 'btn ghost', type: 'button', onclick: () => { draft = null; selected = null; msg(''); render(); } }, 'Undo changes'));
    }
    if (ss.mode === 'shared' && !ss.user && draft) bar.append(el('button', { class: 'btn ghost', type: 'button', onclick: async () => { const res = await Store.signIn(); if (!res.ok) msg(res.error, 'bad'); } }, 'Sign in with Google'));
    if (ss.mode === 'shared' && ss.user && !ss.admin && draft) bar.append(el('span', { class: 'small warn' }, 'This account cannot save XIIs: preview only.'));
    if (!autoNow || draft) bar.append(el('button', { class: 'btn ghost', type: 'button', disabled: !draft && !canSave() ? 'disabled' : null, onclick: resetAuto }, 'Reset to automatic'));
    $('xi-bar').className = 'xibar';

    const list = $('xi-list'); list.replaceChildren();
    const groups = { 'Top order': [], 'Middle order': [], Finishers: [], Bowlers: [] };
    xii.forEach((p) => groups[groupOf(p, bats)].push(p));
    Object.entries(groups).forEach(([g, ps]) => { if (!ps.length) return; list.appendChild(el('div', { class: 'grp' }, `${g === 'Bowlers' ? 'Bowlers and others' : g} (${ps.length})`)); ps.sort((a, b) => num(b.rating) - num(a.rating)).forEach((p) => list.appendChild(chip(p, true))); });
    if (!xii.length) list.appendChild(el('div', { class: 'muted small' }, 'Drag players here.'));
    const bench = $('bench-list'); bench.replaceChildren();
    ro.filter((p) => !names.includes(p.player)).sort((a, b) => num(b.rating) - num(a.rating)).forEach((p) => bench.appendChild(chip(p, false)));
    if (bench.childNodes.length === 0) bench.appendChild(el('div', { class: 'muted small' }, 'Everyone in the squad is in the XII.'));
  }
  async function save() {
    const names = current();
    if (names.length < 12 && !confirm(`The XII has only ${names.length} players. The rating will top it up with the most-used players left. Save anyway?`)) return;
    msg('Saving…', 'muted');
    const res = await Store.saveLineup(team, names);
    if (!res.ok) { msg(res.error, 'bad'); return; }
    draft = null; selected = null; msg(`Saved. ${team}'s rating now uses this XII on every page${ss.mode === 'shared' ? ', for every approved viewer' : ''}.`, 'ok'); render();
  }
  async function resetAuto() {
    if (draft && !Store.lineup(team)) { draft = null; selected = null; msg(''); render(); return; }
    if (!canSave()) { draft = null; selected = null; render(); return; }
    msg('Saving…', 'muted');
    const res = await Store.saveLineup(team, null);
    draft = null; selected = null; msg(res.ok ? 'Back to the automatic pick.' : res.error, res.ok ? 'ok' : 'bad'); render();
  }

  // ---------- analysis ----------
  function combo() {
    const xii = lu.xii, os = xii.filter((p) => p.overseas).length, wk = xii.filter((p) => p.wk), lefties = lu.bats.filter((p) => p.hand === 'L').length;
    const bowl = lu.bowls, pace = bowl.filter((p) => p.bowl_type === 'Pace').length, spin = bowl.filter((p) => p.bowl_type === 'Spin').length;
    const styles = [...new Set(bowl.map((p) => p.style_name).filter((s) => s && s !== '—'))];
    const allr = xii.filter((p) => Engine.isB(p) && Engine.balls(p) >= 100).length, gen = xii.filter(Engine.isB).length;
    const line = (ok, lab, val, note) => el('div', { style: { display: 'flex', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--line)' } },
      el('span', { class: ok === true ? 'up' : ok === false ? 'dn' : 'warn', style: { width: '18px' } }, ok === true ? '✓' : ok === false ? '✗' : '!'),
      el('div', { style: { flex: 1 } }, el('b', {}, lab), ' ', val, note ? el('div', { class: 'small muted' }, note) : null));
    $('combo').replaceChildren(
      line(xii.length === 12 ? true : false, 'Players in the XII:', `${xii.length} of 12`, xii.length < 12 ? 'The rating tops it up with the most-used players left.' : null),
      line(os === 4 ? true : null, 'Overseas in the XII:', `${os} of 4`, os < 4 ? 'Room for one more overseas player in the side.' : null),
      line(wk.length > 0, 'Wicketkeeper:', wk.length ? wk.map((p) => p.player).join(', ') : 'none in the XII', wk.length ? null : 'No specialist keeper among the 12.'),
      line(lefties >= 2 ? true : lefties === 1 ? null : false, 'Left-handers in the top 7:', String(lefties), lefties < 2 ? 'A left-hander would help against spin match-ups.' : null),
      line(gen >= 6, 'Genuine bowlers in the XII:', String(gen), gen < 6 ? 'Fewer than six real bowling options: part-timers would have to bowl.' : null),
      line(pace >= 3 && spin >= 2 ? true : null, 'Bowling unit (6 who bowl most):', `${pace} pace · ${spin} spin`, styles.length ? `Styles: ${styles.join(', ')}` : null),
      line(allr >= 2 ? true : null, 'All-rounders (bat and bowl regularly):', String(allr), null),
      line(null, 'Gaps to fill:', r.gaps.map(L).join(', '), `Strongest: ${r.strengths.map(L).join(', ')}`));
  }
  function charts() {
    const cats = V3.bat.concat(V3.bowl, V3.rec, ['continuity']);
    hbars($('comp-chart'), cats.map((k) => {
      const v = r.S[k], med = d3.median(view.board, (d) => d.S[k]), rank = view.board.slice().sort((a, b) => b.S[k] - a.S[k]).findIndex((d) => d.team === team) + 1;
      return { label: L(k), value: v, color: COLORS[team], opacity: v >= med ? 1 : 0.4, mark: med, lines: [`League median ${fmt(med)} · rank ${rank} of 10`, `Weight ${V3.weights[k]}`, draft ? `Saved XII: ${fmt(rSaved.S[k])}` : ''] };
    }), { lo: 0, hi: 100, left: 180, right: 40, bh: 24, dp: 0, aria: 'Rating components against the league median' });
    const seasons = [['IPL 2024', r.win24], ['IPL 2025', r.win25], ['IPL 2026', r.win26]].filter((s) => s[1] != null);
    hbars($('perf-chart'), seasons.map(([s, w]) => ({ label: s, value: 100 * w, color: COLORS[team], lines: ['Share of completed games won'] })), { lo: 0, hi: 100, left: 80, right: 50, bh: 30, dp: 0, aria: 'Win share by season' });
    const f = (lab, val) => el('div', {}, lab, el('b', {}, val));
    $('perf-facts').replaceChildren(f('Win % (weighted 2024–26)', `${fmt(100 * r.vals.h_win_pct, 0)}%`), f('Runs scored minus conceded per over', sgn(r.vals.h_run_diff)), f('Close games won', `${fmt(100 * r.vals.h_close_win, 0)}%`), f('Record score (0–100)', fmt(r.record)));
  }
  // order: players who fix the XII's weakest areas first (by how much they lift them), then everyone else by team gain
  const byGap = (a, b) => ((b.gap > 0.05) - (a.gap > 0.05)) || b.gap - a.gap || b.gain - a.gain;
  function buys() {
    const rs = r, src = view;                      // the XII on screen: the edited one while editing
    let rows = (src.gains || []).filter((g) => g.team === team);
    const f = F.role;
    if (f === 'bat') rows = rows.filter((g) => !Engine.isB(g.p)); else if (f === 'pace') rows = rows.filter((g) => g.p.bowl_type === 'Pace'); else if (f === 'spin') rows = rows.filter((g) => g.p.bowl_type === 'Spin');
    else if (f === 'wk') rows = rows.filter((g) => g.p.wk); else if (f === 'left') rows = rows.filter((g) => g.p.hand === 'L'); else if (f === 'india') rows = rows.filter((g) => !g.p.overseas);
    if (F.afford) rows = rows.filter((g) => !g.stretch);
    if (!F.bench) rows = rows.filter((g) => g.gain > 0);
    rows.sort(F.sort === 'gain' ? (a, b) => b.gain - a.gain || b.gap - a.gap : byGap);
    $('buy-gaps').replaceChildren(el('span', { class: 'muted small' }, draft ? 'Weakest areas of your edited XII: ' : 'Weakest areas of this XII: '),
      ...rs.gaps.map((k) => el('span', { class: 'gapchip', title: `${L(k)}: ${fmt(rs.S[k], 0)} out of 100 (league median ${fmt(d3.median(view.board, (d) => d.S[k]), 0)})` }, `${L(k)} `, el('b', {}, fmt(rs.S[k], 0)))));
    $('buys-sub').textContent = (draft ? 'Worked out for the XII you are editing (not saved yet). ' : '') + (rs.slots_left <= 0 ? 'Squad full: no more buys possible.' : `Players ${team} can fit: a squad slot (${rs.slots_left} left), an overseas slot where needed (${rs.os_left} left), and the low end of his likely price within ₹${fmt(Math.max(0, rs.room), 2)} cr (purse less ₹0.3 crore for each other open slot). Each is tried in his best XII spot. "Fixes" lists the weak areas he lifts himself, as one of the top 7 batters or 6 main bowlers; "Gap score" is how much he lifts them, in rating points out of 100.`);
    const tb = document.querySelector('#buys tbody'); tb.replaceChildren();
    rows = rows.slice(0, 30);
    if (!rows.length) { tb.appendChild(el('tr', {}, el('td', { colspan: 10, class: 'muted' }, rs.slots_left <= 0 ? 'This squad is full.' : F.bench ? 'No available player fits these filters, slots and purse.' : 'No available player would lift the rating with these filters. Tick "include players who would not change the rating" to see the rest.'))); return; }
    rows.forEach((g) => tb.appendChild(el('tr', {},
      el('td', {}, el('b', {}, g.player + (g.p.overseas ? ' ✈' : '')), el('div', { class: 'small muted' }, `${g.p.set} · ${g.p.country}`)), el('td', { class: 'muted' }, profile(g.p) || '—'),
      el('td', { class: 'n' }, badge(g.p.rating)),
      el('td', {}, g.fixes && g.fixes.length ? g.fixes.map((x) => el('span', { class: 'gapchip on' }, x)) : el('span', { class: 'muted' }, g.fills ? `Lifts ${g.fills.toLowerCase()}` : '—')),
      el('td', { class: 'n ' + (g.gap > 0.05 ? 'g' : '') }, g.gap > 0.05 ? sgn(g.gap) : '–'),
      el('td', { class: 'n ' + (g.gain > 0 ? 'g' : '') }, g.gain > 0 ? sgn(g.gain) : '0.0'), el('td', { class: 'n' }, fmt(g.after)),
      el('td', { class: 'muted' }, g.replaces || (g.gain > 0 ? 'open XII spot' : 'bench')), el('td', { class: 'n' }, `${fmt(g.p.mkt_lo, 2)}–${fmt(g.p.mkt_hi, 2)}`),
      el('td', { class: 'warn small' }, g.stretch ? 'Top of range is over budget' : ''))));
  }
  function squad() {
    const inx = new Set(lu.xii.map((p) => p.player)), tb = document.querySelector('#squad tbody'); tb.replaceChildren();
    ro.slice().sort((a, b) => (inx.has(b.player) - inx.has(a.player)) || ((b.src === 'Auction') - (a.src === 'Auction')) || num(b.rating) - num(a.rating)).forEach((p) => tb.appendChild(el('tr', {},
      el('td', {}, p.player + (p.overseas ? ' ✈' : '') + (Engine.CAPTAINS.has(p.player) ? ' ★' : ''), p.src === 'Auction' ? el('span', { class: 'tag', style: { marginLeft: '6px' } }, 'new') : null),
      el('td', {}, inx.has(p.player) ? '✓' : ''), el('td', {}, p.bat_role === 'Lower order' ? '—' : `${p.bat_role}${p.hand === 'L' ? ' · L' : p.hand === 'R' ? ' · R' : ''}`),
      el('td', {}, Engine.isB(p) || num(p.bowl_idx) > 0 ? p.style_name || p.bowl_type : '—'), el('td', { class: 'n' }, badge(p.rating)),
      el('td', { class: 'n' }, p.bat_idx == null ? '–' : p.bat_idx), el('td', { class: 'n' }, p.bowl_idx == null ? '–' : p.bowl_idx), el('td', { class: 'n' }, p.price == null ? '' : fmt(p.price, 2)))));
  }
  function render() {
    st = Engine.compute(Store.all());
    if (!st.board.some((t) => t.team === team)) team = st.board[0].team;
    rSaved = st.board.find((t) => t.team === team);
    if (draft) { const have = new Set((st.rosters[team] || []).map((p) => p.player)); draft = draft.filter((n) => have.has(n)); }
    view = draft ? Engine.previewXII(Store.all(), team, draft, true) : st;
    r = view.board.find((t) => t.team === team); ro = view.rosters[team] || []; lu = view.lineups[team];
    document.title = `${team} · Team analysis · IPL 2027 Auction Lab`;
    head(); xiEditor(); combo(); charts(); buys(); squad();
  }
  render();
  Store.onChange(render);
  Store.onStatus((s) => { ss = s; xiEditor(); });
  let t; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(charts, 200); });
})();
