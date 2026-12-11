/* Auction room: record sales, board set by set, live ratings */
(function () {
  const { el, fmt, sgn, teamChip, badge, tags, COLORS, INK, hbars, num } = UI;
  UI.nav('auction.html');
  const $ = (id) => document.getElementById(id);
  const S = { set: 1, q: '', status: 'unsold', sort: 'order' };
  const AUCTION = Engine.PLAYERS.filter((p) => p.src === 'Auction');
  Engine.TEAMS.map((t) => t.team).sort().forEach((t) => $('sale-team').appendChild(el('option', { value: t }, t)));
  let st, ss = Store.status();
  const canEdit = () => ss.mode === 'local' || ss.admin;
  const where = () => (ss.mode === 'shared' ? 'the shared auction (every approved viewer sees this)' : 'this browser');

  const msg = (text, cls) => { const m = $('sale-msg'); m.textContent = text; m.className = 'msg ' + cls; m.hidden = !text; };
  const showInfo = () => {
    const p = AUCTION.find((x) => x.player === $('sale-player').value.trim());
    $('sale-info').textContent = p ? `${p.set} · ${p.country} · base ₹${fmt(p.base, 2)} cr · likely ₹${fmt(p.mkt_lo, 2)}–${fmt(p.mkt_hi, 2)} cr · rating ${p.rating == null ? '–' : p.rating}` : '';
  };
  $('sale-player').addEventListener('input', showInfo);
  $('sale-save').onclick = async () => {
    const player = $('sale-player').value.trim(), team = $('sale-team').value, price = Number($('sale-price').value);
    if (!player || !team || !(price >= 0.3)) return msg('Pick a player from the list and a team, and enter a price of at least ₹0.3 crore.', 'bad');
    const p = AUCTION.find((x) => x.player === player); if (!p) return msg("That name isn't in the auction list. Pick it from the suggestions as you type.", 'bad');
    const st0 = Engine.compute(Store.all()), row = st0.board.find((r) => r.team === team);
    if (st0.sold.has(player)) return msg(`${player} is already recorded as sold to ${st0.sold.get(player).team}. Undo that sale first.`, 'bad');
    const over = row && (price > row.purse_left || row.slots_left <= 0 || (p.overseas && row.os_left <= 0));
    $('sale-save').disabled = true; msg('Saving…', 'muted');
    const res = await Store.add({ player, team, price });
    $('sale-save').disabled = !canEdit();
    if (!res.ok) return msg(res.error, 'bad');
    msg(over ? `Saved ${player} to ${team} for ₹${fmt(price, 2)} cr, but check it: this takes ${team} past its purse, squad slots or overseas slots.`
      : `Saved: ${player} to ${team} for ₹${fmt(price, 2)} cr. Ratings updated${ss.mode === 'shared' ? ' on every approved screen' : ''}.`, over ? 'warn' : 'ok');
    $('sale-player').value = ''; $('sale-price').value = ''; showInfo(); $('sale-player').focus();
  };
  $('sale-price').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('sale-save').click(); });
  $('exp').onclick = () => Store.exportCsv();
  $('imp').onchange = (e) => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(async (t) => {
      const list = Store.parseCsv(t); e.target.value = '';
      if (!list.length) return msg('No sales found in that file.', 'bad');
      if (confirm(`Replace the sales in ${where()} with the ${list.length} sales in that file?`)) { const r = await Store.replaceAll(list); msg(r.ok ? `Imported ${list.length} sales.` : r.error, r.ok ? 'ok' : 'bad'); }
    });
  };
  $('clr').onclick = async () => { if (confirm(`Remove every recorded sale from ${where()}?`)) { const r = await Store.clear(); if (!r.ok) msg(r.error, 'bad'); } };
  $('search').addEventListener('input', (e) => { S.q = e.target.value.trim().toLowerCase(); board(); });
  $('status').onchange = (e) => { S.status = e.target.value; board(); };
  $('sort').onchange = (e) => { S.sort = e.target.value; board(); };

  function liveCard() {
    const box = $('live-card'); box.replaceChildren();
    if (ss.mode === 'local') {
      box.appendChild(el('div', {}, el('b', {}, 'Saving to this browser only'),
        el('div', { class: 'small muted' }, "Sales sync across tabs on this computer. To show them live on everyone's screen, add your Firebase details to assets/js/config.js (see the README).")));
    } else if (ss.state === 'error') {
      box.appendChild(el('div', {}, el('b', { class: 'dn' }, 'Not connected to the shared auction'), el('div', { class: 'small muted' }, ss.error)));
    } else if (!ss.user) {
      box.appendChild(el('div', {}, el('b', {}, 'Live auction: approved accounts only'),
        el('div', { class: 'small muted', style: { margin: '4px 0 10px' } }, 'You are seeing the pre-auction picture. Sign in with an approved Google account to see the live sales, saved XIIs and weights.'),
        el('button', { class: 'btn', type: 'button', onclick: async () => { const r = await Store.signIn(); if (!r.ok) msg(r.error, 'bad'); } }, 'Sign in with Google')));
    } else if (ss.state === 'checking') {
      box.appendChild(el('div', {}, el('b', {}, 'Checking access…')));
    } else if (!ss.viewer) {
      box.appendChild(el('div', {}, el('b', { class: 'warn' }, 'This account is not approved yet'),
        el('div', { class: 'small muted', style: { margin: '4px 0 6px' } }, 'To get access, send the site owner this account code (it is not your email or password):'),
        el('code', { class: 'uid' }, ss.user.uid),
        el('div', { style: { marginTop: '8px' } }, el('button', { class: 'btn ghost', type: 'button', onclick: () => Store.signOut() }, 'Sign out'))));
    } else {
      const live = ss.state === 'live';
      box.appendChild(el('div', {}, el('b', { class: ss.admin ? 'up' : '' }, (live ? '● Live · ' : 'Connecting… · ') + (ss.admin ? 'you can record sales' : 'view only')),
        el('div', { class: 'small muted', style: { margin: '4px 0 8px' } }, `Signed in${ss.user.name ? ' as ' + ss.user.name : ''}. ` + (ss.admin ? 'Every sale you save appears on every approved screen.' : 'You see every sale as it is entered; only admins can record them.')),
        el('button', { class: 'btn ghost', type: 'button', onclick: () => Store.signOut() }, 'Sign out')));
    }
    ['sale-save', 'clr'].forEach((id) => { $(id).disabled = !canEdit(); });
    $('imp').disabled = !canEdit();
  }

  function chips() {
    const box = $('set-chips'); box.replaceChildren();
    const sets = d3.rollups(AUCTION, (v) => ({ n: v.length, code: v[0].set, name: v[0].set_name, left: v.filter((p) => !st.sold.has(p.player)).length }), (p) => p.set_no).sort((a, b) => a[0] - b[0]);
    const mk = (val, label, n) => box.appendChild(el('button', { class: 'chip' + (S.set === val ? ' on' : ''), type: 'button', onclick: () => { S.set = val; chips(); board(); } }, label, n != null ? el('span', { class: 'n' }, n) : null));
    mk(0, 'All sets', `${AUCTION.length - st.sold.size} left`);
    sets.forEach(([no, v]) => mk(no, `${no} · ${v.code} ${v.name}`, v.left === v.n ? v.n : `${v.left}/${v.n}`));
  }
  function board() {
    const best = new Map(); st.gains.forEach((g) => { const b = best.get(g.player); if (!b || g.gain > b.gain) best.set(g.player, g); });
    let rows = AUCTION.slice();
    if (!S.q && S.set) rows = rows.filter((r) => r.set_no === S.set);
    if (S.q) rows = rows.filter((r) => [r.player, r.country, r.set, r.set_name, r.bat_role, r.style_name, r.spec].join(' ').toLowerCase().includes(S.q));
    if (S.status === 'sold') rows = rows.filter((r) => st.sold.has(r.player)); else if (S.status === 'unsold') rows = rows.filter((r) => !st.sold.has(r.player));
    const gv = (r) => (best.get(r.player) || {}).gain || 0;
    if (S.sort === 'rating') rows.sort((a, b) => num(b.rating) - num(a.rating)); else if (S.sort === 'gain') rows.sort((a, b) => gv(b) - gv(a)); else rows.sort((a, b) => num(a.sr) - num(b.sr));
    const tb = document.querySelector('#board tbody'); tb.replaceChildren();
    if (!rows.length) { tb.appendChild(el('tr', {}, el('td', { colspan: 9, class: 'muted' }, 'No players match.'))); return; }
    rows.forEach((r) => {
      const sale = st.sold.get(r.player), g = best.get(r.player);
      tb.appendChild(el('tr', { class: sale ? 'sold' : '' },
        el('td', { class: 'n' }, r.sr),
        el('td', {}, el('b', {}, r.player + (r.overseas ? ' ✈' : '')), el('div', { class: 'small muted' }, `${r.set} · ${r.country}${r.age ? ' · ' + r.age : ''}`)),
        el('td', {}, tags(r)),
        el('td', { class: 'n' }, badge(r.rating, `Batting index ${r.bat_idx == null ? '–' : r.bat_idx} · Bowling index ${r.bowl_idx == null ? '–' : r.bowl_idx}`)),
        el('td', { class: 'n' }, fmt(r.base, 2)),
        el('td', { class: 'n' }, r.mkt_lo == null ? '–' : `${fmt(r.mkt_lo, 2)}–${fmt(r.mkt_hi, 2)}`),
        el('td', { class: 'nowrap' }, !sale && g && g.gain > 0 ? el('span', { title: `${g.fills}${g.replaces ? ' · in place of ' + g.replaces : ''}` }, teamChip(g.team), ' ', el('span', { class: 'g' }, sgn(g.gain))) : sale ? '' : '–'),
        el('td', {}, sale ? el('span', { class: 'tag solid', style: { background: COLORS[sale.team], color: INK[sale.team] || '#fff' } }, `${sale.team} ₹${fmt(sale.price, 2)} cr`) : 'Unsold'),
        el('td', {}, sale || !canEdit() ? null : el('button', { class: 'btn ghost', type: 'button', onclick: () => { $('sale-player').value = r.player; showInfo(); $('sale-price').value = ''; window.scrollTo({ top: 0, behavior: 'smooth' }); $('sale-team').focus(); } }, 'Sell'))));
    });
  }
  function render() {
    st = Engine.compute(Store.all());
    const dl = $('pl-options'); dl.replaceChildren(...AUCTION.filter((p) => !st.sold.has(p.player)).sort((a, b) => a.player.localeCompare(b.player)).map((p) => el('option', { value: p.player, label: `${p.set} · ${p.country} · base ₹${fmt(p.base, 2)} cr` })));
    hbars($('mini-chart'), st.board.map((r) => ({ label: r.team, value: r.overall, color: COLORS[r.team], href: `team.html?team=${r.team}`, extra: r.change ? sgn(r.change) : '', extraClass: r.change > 0 ? 'up' : 'dn',
      lines: [`₹${fmt(r.purse_left, 2)} cr left · ${r.slots_left} slots · ${r.os_left} overseas`] })), { left: 46, right: 70, bh: 24, aria: 'Live team ratings' });
    const tb = document.querySelector('#sales-table tbody'); tb.replaceChildren();
    const sales = Store.all().sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
    if (!sales.length) tb.appendChild(el('tr', {}, el('td', { colspan: 4, class: 'muted' }, 'No sales yet.')));
    sales.forEach((s) => tb.appendChild(el('tr', {}, el('td', {}, s.player), el('td', {}, teamChip(s.team)), el('td', { class: 'n' }, fmt(s.price, 2)),
      el('td', {}, canEdit() ? el('button', { class: 'btn ghost', type: 'button', onclick: async () => { const r = await Store.remove(s.id); if (!r.ok) msg(r.error, 'bad'); } }, 'Undo') : null))));
    chips(); board();
  }
  render();
  Store.onChange(render);
  Store.onStatus((s) => { ss = s; liveCard(); render(); });
  let t; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(render, 200); });
})();
