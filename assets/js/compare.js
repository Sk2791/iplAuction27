/* Compare players: value to each team at a price you set */
(function () {
  const { el, fmt, sgn, teamChip, badge, profile, COLORS, hbars, num } = UI;
  UI.nav('compare.html');
  const $ = (id) => document.getElementById(id);
  const KEY = 'ipl2027-compare-v1', AUCTION = Engine.PLAYERS.filter((p) => p.src === 'Auction');
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
  let picked = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(picked)); } catch (e) { /* private mode */ } };
  const defPrice = (p) => +(p.mkt_lo != null ? (num(p.mkt_lo) + num(p.mkt_hi)) / 2 : num(p.base) || 0.3).toFixed(2);
  let showSold = false, st;

  function add() {
    const name = $('add-player').value.trim(), p = AUCTION.find((x) => x.player === name);
    if (!p || picked.some((x) => x.player === name)) { $('add-player').value = ''; return; }
    if (picked.length >= 4) picked.shift();
    picked.push({ player: name, price: defPrice(p) }); save(); $('add-player').value = ''; render();
  }
  $('add-btn').onclick = add;
  $('add-player').addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
  $('add-player').addEventListener('change', add);
  $('clear-btn').onclick = () => { picked = []; save(); render(); };
  $('show-sold').onchange = (e) => { showSold = e.target.checked; render(); };

  function render() {
    st = Engine.compute(Store.all());
    $('cmp-options').replaceChildren(...AUCTION.filter((p) => showSold || !st.sold.has(p.player)).sort((a, b) => a.player.localeCompare(b.player)).map((p) => el('option', { value: p.player, label: `${p.set} · likely ₹${fmt(p.mkt_lo, 2)}–${fmt(p.mkt_hi, 2)} cr` })));
    if (!picked.length) {
      // a starting example: the four players still available with the highest expected prices
      AUCTION.filter((p) => !st.sold.has(p.player) && p.rating != null).sort((a, b) => num(b.mkt_hi) - num(a.mkt_hi) || b.rating - a.rating).slice(0, 4).forEach((p) => picked.push({ player: p.player, price: defPrice(p) }));
    }
    const res = picked.map((x) => ({ x, p: AUCTION.find((q) => q.player === x.player), v: Engine.valueAcrossTeams(st, x.player, num(x.price)) })).filter((r) => r.p);
    const bestOf = (v) => v.filter((g) => g.can && g.gain > 0).sort((a, b) => b.per_cr - a.per_cr)[0];

    const box = $('picked'); box.replaceChildren();
    res.forEach(({ x, p, v }) => {
      const best = bestOf(v), most = v.filter((g) => g.can).sort((a, b) => b.gain - a.gain)[0], sale = st.sold.get(p.player);
      const price = el('input', { class: 'txt', type: 'number', min: '0.3', step: '0.05', value: x.price, style: { width: '110px' } });
      price.addEventListener('change', () => { x.price = Math.max(0.3, num(price.value)); save(); render(); });
      box.appendChild(el('div', { class: 'pc' },
        el('div', { class: 'h' }, el('div', {}, el('b', {}, p.player + (p.overseas ? ' ✈' : '')), el('div', { class: 'small muted' }, `${p.set} · ${p.country} · ${profile(p) || p.spec}`)), badge(p.rating, `Batting index ${p.bat_idx == null ? '–' : p.bat_idx} · Bowling index ${p.bowl_idx == null ? '–' : p.bowl_idx}`)),
        el('div', { class: 'small muted' }, `Base ₹${fmt(p.base, 2)} cr · likely ₹${fmt(p.mkt_lo, 2)}–${fmt(p.mkt_hi, 2)} cr`, sale ? el('span', { class: 'warn' }, ` · sold to ${sale.team} for ₹${fmt(sale.price, 2)} cr`) : null),
        el('label', { class: 'small muted', style: { display: 'flex', alignItems: 'center', gap: '8px' } }, 'Your price ₹ cr', price),
        el('div', { class: 'best' }, best ? [el('span', { class: 'muted' }, 'Best value: '), teamChip(best.team, true), ' ', el('span', { class: 'g' }, sgn(best.gain)), el('span', { class: 'muted' }, ` · ${fmt(best.per_cr, 2)} pts per crore`)] : el('span', { class: 'muted' }, 'No team that can afford him gains at this price.')),
        most && best && most.team !== best.team && most.gain > 0 ? el('div', { class: 'small muted' }, 'Biggest lift: ', teamChip(most.team, true), ` ${sgn(most.gain)}`) : null,
        el('button', { class: 'btn ghost', type: 'button', onclick: () => { picked = picked.filter((q) => q.player !== p.player); save(); render(); } }, 'Remove')));
    });

    const mt = $('matrix'); mt.replaceChildren();
    if (!res.length) { $('value-chart').replaceChildren(el('p', { class: 'muted' }, 'Add players above.')); return; }
    mt.appendChild(el('thead', {}, el('tr', {}, el('th', {}, 'Team'), el('th', { class: 'n' }, 'Rating'), el('th', { class: 'n' }, 'Can spend ₹cr'),
      ...res.map(({ x, p }) => el('th', { class: 'n' }, `${p.player} @ ₹${fmt(x.price, 2)}`)))));
    const tb = el('tbody'); mt.appendChild(tb);
    st.board.forEach((t) => {
      tb.appendChild(el('tr', {}, el('td', {}, teamChip(t.team, true)), el('td', { class: 'n' }, fmt(t.overall)), el('td', { class: 'n' }, fmt(Math.max(0, t.room), 2)),
        ...res.map(({ v }) => {
          const g = v.find((q) => q.team === t.team), best = bestOf(v), isBest = best && best.team === t.team;
          const bg = g.can && g.gain > 0 ? `color-mix(in srgb, var(--ok) ${Math.min(55, 10 + g.gain * 12)}%, transparent)` : 'transparent';
          return el('td', { class: 'n', style: { background: bg, fontWeight: isBest ? 800 : 400, color: g.can ? null : 'var(--muted)' }, title: g.can ? `${g.fills || 'No change'}${g.replaces ? ' · in place of ' + g.replaces : ''} · ${fmt(g.per_cr, 2)} pts per crore` : g.why },
            g.can ? (g.gain > 0 ? sgn(g.gain) : '0.0') : '—', isBest ? ' ★' : '');
        })));
    });

    const vc = $('value-chart'); vc.replaceChildren();
    const grid = el('div', { class: 'grid2' }); vc.appendChild(grid);
    res.forEach(({ x, p, v }) => {
      const rows = v.filter((g) => g.can && g.gain > 0).sort((a, b) => b.per_cr - a.per_cr);
      const c = el('div', { class: 'chart', style: { minHeight: '60px' } });
      grid.appendChild(el('div', {}, el('h3', {}, `${p.player} at ₹${fmt(x.price, 2)} cr`), rows.length ? c : el('p', { class: 'muted small' }, 'No team that can afford him gains at this price.')));
      if (rows.length) requestAnimationFrame(() => hbars(c, rows.map((g) => ({ label: g.team, value: g.per_cr, color: COLORS[g.team], href: `team.html?team=${g.team}`, lines: [`Gain ${sgn(g.gain)} → rating ${fmt(g.after)}`, g.fills ? `Lifts ${g.fills}` : '', g.replaces ? `In place of ${g.replaces}` : ''] })), { lo: 0, hi: Math.max(0.1, d3.max(rows, (g) => g.per_cr) * 1.15), left: 50, right: 60, bh: 24, dp: 2, aria: `Rating points per crore for ${p.player}` }));
    });
  }
  render();
  Store.onChange(render);
  let t; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(render, 200); });
})();
