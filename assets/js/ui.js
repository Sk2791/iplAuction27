/* Shared page pieces: navigation, formatting, colours, small components and charts. */
(function () {
  const num = Engine.num;
  const COLORS = { CSK: '#F9CD05', MI: '#004BA0', RCB: '#EC1C24', KKR: '#3A225D', SRH: '#FF822A', DC: '#17449B', GT: '#1C2C5B', PBKS: '#DD1F2D', RR: '#EA1A85', LSG: '#00A7E5' };
  const INK = { CSK: '#1a1a1a' };
  const fmt = (v, d = 1) => (v == null || v === '' || isNaN(+v) ? '–' : (+v).toFixed(d));
  const sgn = (v) => (v > 0 ? '+' : '') + fmt(v);
  const el = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (v == null || v === false) return; if (k === 'class') e.className = v; else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v); else if (k.startsWith('on')) e[k] = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v); });
    kids.flat().forEach((c) => { if (c == null || c === false) return; e.appendChild(c instanceof Node ? c : document.createTextNode(String(c))); });
    return e;
  };
  // red-to-green background for a 0-100 score (50 = league average)
  const heat = (v) => { if (v == null || v === '') return 'transparent'; const t = Math.max(0, Math.min(1, (num(v) - 20) / 60)); return t >= 0.5 ? `color-mix(in srgb, var(--ok) ${Math.round((t - 0.5) * 80)}%, transparent)` : `color-mix(in srgb, var(--bad) ${Math.round((0.5 - t) * 80)}%, transparent)`; };
  const teamChip = (team, link) => { const kids = [el('i', { style: { background: COLORS[team] || '#999' } }), team]; return link ? el('a', { class: 'team', href: `team.html?team=${team}` }, ...kids) : el('span', { class: 'team' }, ...kids); };
  const badge = (v, title) => el('span', { class: 'rating', style: { background: heat(v) }, title }, v == null ? '–' : String(v));
  const profile = (p) => [p.bat_role && p.bat_role !== 'Lower order' ? p.bat_role : '', Engine.isB(p) || num(p.bowl_idx) > 0 ? p.style_name || p.bowl_type : '', p.hand === 'L' ? 'left-hand bat' : '', p.wk ? 'keeper' : ''].filter((x) => x && x !== '—').join(' · ');
  const tags = (p) => {
    const box = el('span', { class: 'tags' }), add = (t, c) => box.appendChild(el('span', { class: 'tag' + (c ? ' ' + c : '') }, t));
    if (p.bat_role && p.bat_role !== 'Lower order') add(p.bat_role);
    if (p.hand === 'L') add('Left-hand bat', 'l');
    if (p.style_name && (Engine.isB(p) || num(p.bowl_idx) > 0)) add(p.style_name, p.bowl_type === 'Spin' ? 'spin' : 'pace');
    if (p.wk) add('Keeper');
    if (!box.childNodes.length) add(p.spec || '—');
    return box;
  };
  const params = () => Object.fromEntries(new URLSearchParams(location.search));

  function nav(active) {
    const items = [['index.html', 'Home'], ['auction.html', 'Auction room'], ['team.html', 'Team analysis'], ['compare.html', 'Compare players'], ['weights.html', 'Weights'], ['about.html', 'How it works']];
    const strip = el('div', { class: 'strip' }, ...Object.values(COLORS).map((c) => el('span', { style: { background: c } })));
    const links = el('nav', { class: 'links' }, ...items.map(([href, label]) => el('a', { href, class: href === active ? 'on' : '' }, label)));
    const sold = el('span', { class: 'navsold', id: 'nav-sold' });
    const bar = el('header', { class: 'topbar' }, el('div', { class: 'inner' }, el('a', { class: 'brand', href: 'index.html' }, el('b', {}, 'IPL 2027'), ' Auction Lab'), links, sold), strip);
    document.body.prepend(bar);
    const mode = el('span', { class: 'navsold', id: 'nav-mode' });
    bar.querySelector('.inner').appendChild(mode);
    const upd = (s) => { const n = new Set(s.map((x) => x.player)).size; sold.textContent = n ? `${n} sold` : 'Pre-auction'; };
    upd(Store.all()); Store.onChange(upd);
    Store.onStatus((st) => {
      const live = st.mode === 'shared' && st.state === 'live', err = st.state === 'error';
      const label = st.mode !== 'shared' ? 'This browser only' : live ? 'Live' : err ? 'Offline' : st.state === 'signed-out' ? 'Pre-auction view' : st.state === 'not-approved' ? 'Not approved' : 'Connecting…';
      mode.replaceChildren(el('span', { class: 'livedot ' + (live ? 'on' : err ? 'err' : st.mode === 'shared' ? 'wait' : '') }), label);
      mode.title = live ? 'Live auction, shared with approved accounts' : err ? st.error : st.state === 'signed-out' ? 'Sign in on the Auction room page to see the live auction' : st.state === 'not-approved' ? 'This account has not been approved for the live auction' : st.mode === 'shared' ? 'Connecting to the live auction' : 'Sales are saved in this browser only';
    });
  }
  // tooltip kept inside a chart's box
  function tip(box) {
    let t = box.querySelector(':scope > .tip'); if (!t) { t = el('div', { class: 'tip', hidden: true }); box.appendChild(t); }
    return {
      show(ev, title, lines) { t.replaceChildren(el('b', {}, title), ...lines.filter(Boolean).map((l) => el('div', {}, l))); t.hidden = false;
        const r = box.getBoundingClientRect(); let x = ev.clientX - r.left + 12; if (x + t.offsetWidth > box.clientWidth) x = Math.max(0, ev.clientX - r.left - t.offsetWidth - 12); t.style.left = x + 'px'; t.style.top = (ev.clientY - r.top + 12) + 'px'; },
      hide() { t.hidden = true; },
    };
  }
  // horizontal bars: rows [{label, value, color, extra, lines}]
  function hbars(box, rows, o = {}) {
    box.replaceChildren(); if (!rows.length) return;
    const W = box.clientWidth || 600, m = { t: 6, l: o.left || 120, r: o.right || 70, b: 24 }, bh = o.bh || 30, H = m.t + bh * rows.length + m.b;
    const lo = o.lo != null ? o.lo : Math.max(0, Math.floor((d3.min(rows, (d) => d.value) - 8) / 10) * 10), hi = o.hi != null ? o.hi : Math.min(100, Math.ceil((d3.max(rows, (d) => d.value) + 4) / 10) * 10);
    const svg = d3.select(box).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', o.aria || 'Bar chart');
    const x = d3.scaleLinear().domain([lo, hi]).range([m.l, W - m.r]);
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(Math.max(3, Math.floor((W - m.l) / 80))));
    const tt = tip(box);
    rows.forEach((d, i) => {
      const y = m.t + bh * i;
      const g = svg.append('g').style('cursor', d.href ? 'pointer' : null).on('click', () => { if (d.href) location.href = d.href; });
      g.append('text').attr('class', 'lbl strong').attr('x', 0).attr('y', y + bh / 2 + 4).text(d.label);
      g.append('rect').attr('x', x(lo)).attr('y', y + 5).attr('height', bh - 10).attr('rx', 5).attr('width', Math.max(0, x(d.value) - x(lo))).style('fill', d.color).style('fill-opacity', d.opacity == null ? 1 : d.opacity)
        .on('mousemove', (ev) => tt.show(ev, d.tipTitle || `${d.label}: ${fmt(d.value)}`, d.lines || [])).on('mouseleave', () => tt.hide());
      if (d.mark != null) g.append('line').attr('x1', x(d.mark)).attr('x2', x(d.mark)).attr('y1', y + 2).attr('y2', y + bh - 2).attr('class', 'median');
      const t = g.append('text').attr('class', 'lbl strong').attr('x', Math.max(x(d.value), d.mark != null ? x(d.mark) : 0) + 8).attr('y', y + bh / 2 + 4).text(fmt(d.value, o.dp == null ? 1 : o.dp));
      if (d.extra) t.append('tspan').attr('dx', 6).attr('class', d.extraClass || '').text(d.extra);
    });
  }
  window.UI = { COLORS, INK, fmt, sgn, el, heat, teamChip, badge, profile, tags, params, nav, tip, hbars, num };
})();
