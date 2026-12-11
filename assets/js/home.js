/* Home: team ratings and team summary cards */
(function () {
  const { el, fmt, sgn, heat, teamChip, COLORS, hbars, V3 = Engine.V3 } = UI;
  UI.nav('index.html');
  const L = (k) => Engine.V3.labels[k];

  function render() {
    const st = Engine.compute(Store.all()), b = st.board, top = b[0];
    const riser = b.slice().sort((x, y) => y.change - x.change)[0];
    document.getElementById('lede').textContent = `${top.name} lead on ${fmt(top.overall)}. ` + (st.totals.sold ? `${st.totals.sold} player${st.totals.sold === 1 ? '' : 's'} sold so far.` : 'No sales entered yet: this is the post-retention picture.');
    document.getElementById('k-sold').textContent = st.totals.sold;
    document.getElementById('k-spent').textContent = `₹${fmt(st.totals.spent, 2)} cr`;
    document.getElementById('k-lead').textContent = `${top.team} ${fmt(top.overall)}`;
    document.getElementById('k-riser').textContent = riser.change > 0 ? `${riser.team} ${sgn(riser.change)}` : 'None yet';
    document.getElementById('k-purse').textContent = `₹${fmt(st.totals.purse_left, 2)} cr`;

    hbars(document.getElementById('lb-chart'), b.map((r) => ({
      label: `${r.rank}. ${r.team}`, value: r.overall, color: COLORS[r.team], href: `team.html?team=${r.team}`,
      extra: r.change ? `(${sgn(r.change)})` : '', extraClass: r.change > 0 ? 'up' : 'dn',
      tipTitle: `${r.name}: ${fmt(r.overall)}`, lines: [`Batting ${fmt(r.batting)} · Bowling ${fmt(r.bowling)} · IPL record ${fmt(r.record)}`, `Strongest: ${r.strengths.map(L).join(', ')}`, `Weakest: ${r.gaps.map(L).join(', ')}`, `₹${fmt(r.purse_left, 2)} cr left · ${r.slots_left} slots · click for detail`],
    })), { aria: 'Team ratings, highest first', right: 90 });

    const tb = document.querySelector('#lb-table tbody'); tb.replaceChildren();
    b.forEach((r) => {
      const ch = el('td', { class: 'n ' + (r.change > 0 ? 'up' : r.change < 0 ? 'dn' : '') }, r.change ? sgn(r.change) : '–');
      tb.appendChild(el('tr', {}, el('td', {}, r.rank), el('td', {}, teamChip(r.team, true)),
        el('td', { class: 'n', style: { background: heat(r.overall), fontWeight: 700 } }, fmt(r.overall)), ch,
        ...['batting', 'bowling', 'record'].map((k) => el('td', { class: 'n', style: { background: heat(r[k]) } }, fmt(r[k]))),
        el('td', { class: 'n' }, r.continuity + '%'), el('td', { class: 'n' }, r.bought), el('td', { class: 'n' }, fmt(r.purse_left, 2)), el('td', { class: 'n' }, r.slots_left), el('td', { class: 'n' }, r.os_left)));
    });

    const box = document.getElementById('cards'); box.replaceChildren();
    b.forEach((r) => {
      const buys = st.gains.filter((g) => g.team === r.team && g.gain > 0).sort((x, y) => ((y.gap > 0.05) - (x.gap > 0.05)) || y.gap - x.gap || y.gain - x.gain).slice(0, 3);   // fix the gaps first
      const pill = (t, w) => el('span', { class: 'pill' + (w ? ' warn' : '') }, t);
      box.appendChild(el('a', { class: 'tc', href: `team.html?team=${r.team}` },
        el('span', { class: 'band', style: { background: COLORS[r.team] } }),
        el('div', { class: 'top' }, el('div', { class: 'nm' }, r.team, el('small', {}, r.name)),
          el('div', {}, el('div', { class: 'big' }, fmt(r.overall)), el('div', { class: 'rk' }, `#${r.rank}`, r.change ? el('span', { class: r.change > 0 ? 'up' : 'dn' }, ` ${sgn(r.change)}`) : null))),
        el('div', { class: 'pills' }, pill(`₹${fmt(r.purse_left, 2)} cr left`, r.purse_left < 3), pill(`${r.slots_left} slot${r.slots_left === 1 ? '' : 's'}`, r.slots_left <= 0), pill(`${r.os_left} overseas`, r.os_left <= 0), pill(`Bat ${fmt(r.batting, 0)} · Bowl ${fmt(r.bowling, 0)}`)),
        el('div', { class: 'sg' }, el('div', {}, el('b', { class: 'up' }, '▲ Strong: '), r.strengths.map(L).join(' · ')), el('div', {}, el('b', { class: 'dn' }, '▼ Gaps: '), r.gaps.map(L).join(' · '))),
        el('div', { class: 'buys' }, el('span', { class: 'lab' }, 'Best buys for the gaps'),
          ...(buys.length ? buys.map((g) => el('div', {}, el('span', {}, g.player + (g.p.overseas ? ' ✈' : '')), el('span', { class: 'g' }, `${sgn(g.gain)} · ₹${fmt(g.p.mkt_lo, 2)}–${fmt(g.p.mkt_hi, 2)}`)))
            : [el('div', { class: 'muted' }, r.slots_left <= 0 ? 'Squad full' : 'None that would lift the rating')])),
        el('span', { class: 'more' }, 'Combination, performance and best buys →')));
    });
  }
  render();
  Store.onChange(render);
  let t; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(render, 200); });
})();
