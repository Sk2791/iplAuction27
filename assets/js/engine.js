/* Rating engine: the Team ratings Sheet method, run in the browser.
   Team rating = 18 components, each 50 + 15 x z-score across the 10 teams, weighted as in the Sheet.
   Squad components come from each team's 12 most-used players: top 7 by balls faced bat, top 6 by balls bowled bowl.
   Each player's profile = IPL 2024-26 (venue-adjusted, 2026 weighted 50%) + other T20s in IPL terms, + 60 balls at league average. */
(function () {
  const num = (v) => (v == null || v === '' || isNaN(+v) ? 0 : +v);
  const r1 = (v) => Math.round(v * 10) / 10;
  const V3 = {
    bat_keys: ['r', 'b', 'o', 'bnd', 'ppr', 'ppb', 'ppo', 'midr', 'midb', 'mido', 'dthr', 'dthb'],
    bowl_keys: ['r', 'b', 'wk', 'dots', 'ppw', 'ppc', 'ppb', 'midc', 'midb', 'dthc', 'dthb', 'dthd'],
    prior_bat: [92.435, 60.0, 3.087, 13.116, 29.34, 18.961, 0.804, 40.627, 27.891, 1.262, 22.468, 13.147],
    prior_bowl: [96.218, 60.0, 3.014, 19.57, 0.797, 30.542, 18.965, 42.1, 27.922, 23.576, 13.113, 3.724],
    weights: { p_bat_sr: 8, p_bound: 6, p_pp_rr: 8, p_pp_wl: 7, p_mid_rr: 7, p_mid_wl: 6, p_dth_rr: 9, p_dot: 8, p_pp_wk: 6, p_dth_econ: 6, p_dth_dot: 3, p_wk_per_m: 5, p_bowl_avg: 7, p_econ: 5, h_win_pct: 8, h_run_diff: 8, h_close_win: 7, continuity: 10 },
    signs: { p_bat_sr: 1, p_bound: 1, p_pp_rr: 1, p_pp_wl: -1, p_mid_rr: 1, p_mid_wl: -1, p_dth_rr: 1, p_dot: 1, p_pp_wk: 1, p_dth_econ: -1, p_dth_dot: 1, p_wk_per_m: 1, p_bowl_avg: -1, p_econ: -1, h_win_pct: 1, h_run_diff: 1, h_close_win: 1, continuity: 1 },
    labels: { p_bat_sr: 'Strike rate', p_bound: 'Boundary %', p_pp_rr: 'Powerplay scoring', p_pp_wl: 'Powerplay wickets kept', p_mid_rr: 'Middle-overs scoring',
      p_mid_wl: 'Middle-overs wickets kept', p_dth_rr: 'Finishing (death scoring)', p_dot: 'Dot balls', p_pp_wk: 'Powerplay wickets', p_dth_econ: 'Death economy',
      p_dth_dot: 'Death dot balls', p_wk_per_m: 'Wickets per match', p_bowl_avg: 'Bowling average', p_econ: 'Economy', h_win_pct: 'Win % 2024-26',
      h_run_diff: 'Run difference 2024-26', h_close_win: 'Close games won', continuity: "Last season's side kept" },
  };
  V3.bat = ['p_bat_sr', 'p_bound', 'p_pp_rr', 'p_pp_wl', 'p_mid_rr', 'p_mid_wl', 'p_dth_rr'];
  V3.bowl = ['p_dot', 'p_pp_wk', 'p_dth_econ', 'p_dth_dot', 'p_wk_per_m', 'p_bowl_avg', 'p_econ'];
  V3.rec = ['h_win_pct', 'h_run_diff', 'h_close_win'];
  const K = Object.keys(V3.weights), SQUAD = V3.bat.concat(V3.bowl);
  // Weights can be changed on the Weights page; DEFAULTS are the Team ratings Sheet's.
  const DEFAULTS = Object.assign({}, V3.weights);
  let W, HW, SW;
  function setWeights(w) {
    const next = {};
    K.forEach((k) => { const x = Number(w && w[k]); next[k] = isFinite(x) && x >= 0 ? Math.min(30, x) : DEFAULTS[k]; });
    if (SQUAD.reduce((a, k) => a + next[k], 0) <= 0) SQUAD.forEach((k) => { next[k] = DEFAULTS[k]; }); // squad parts must carry some weight
    V3.weights = next; W = next; HW = V3.rec.reduce((a, k) => a + W[k], 0); SW = SQUAD.reduce((a, k) => a + W[k], 0);
    return next;
  }
  setWeights(DEFAULTS);
  const BI = Object.fromEntries(V3.bat_keys.map((k, i) => [k, i])), WI = Object.fromEntries(V3.bowl_keys.map((k, i) => [k, i]));
  const CAPTAINS = new Set(['Ruturaj Gaikwad', 'Shubman Gill', 'Shreyas Iyer', 'Rajat Patidar', 'Pat Cummins', 'Axar Patel', 'Hardik Pandya', 'Rishabh Pant', 'Riyan Parag', 'Ajinkya Rahane']);

  const norm = (p) => {
    const o = Object.assign({}, p);
    const arr = (v) => (v == null || v === '' ? null : Array.isArray(v) ? v.map(Number) : (() => { try { const j = JSON.parse(v); return Array.isArray(j) ? j.map(Number) : null; } catch (e) { return null; } })());
    o.pb = arr(p.pb); o.pw = arr(p.pw);
    o.l26 = p.l26 && typeof p.l26 === 'object' ? p.l26 : (() => { try { return p.l26 ? JSON.parse(p.l26) : null; } catch (e) { return null; } })();
    return o;
  };
  const balls = (p) => (p.pb ? p.pb[BI.b] : 0), bballs = (p) => (p.pw ? p.pw[WI.b] : 0);
  // how much a player is used: his IPL-led playing record (kept from the original profiles), so the automatic XII follows IPL selection
  const useOf = (p) => (p.u != null ? num(p.u) : balls(p) + bballs(p));
  // a genuine bowler: about 15 overs or more in his weighted record
  const isB = (p) => (p.pw ? bballs(p) >= 90 : p.is_bowler === true);
  const byUse = (roster) => { const xii = []; let n = 0; roster.slice().sort((a, b) => useOf(b) - useOf(a)).forEach((p) => { if (xii.length >= 12 || (p.overseas && n >= 4)) return; xii.push(p); n += p.overseas ? 1 : 0; }); return xii; };

  // one team's projected numbers from a given XII
  function raw(team, lastTot, squad, xii) {
    const bats = xii.slice().sort((a, b) => balls(b) - balls(a)).slice(0, 7), bowls = xii.slice().sort((a, b) => bballs(b) - bballs(a)).slice(0, 6);
    const sb = V3.bat_keys.map(() => 0), sw = V3.bowl_keys.map(() => 0);
    bats.forEach((p) => V3.bat_keys.forEach((k, i) => { sb[i] += (p.pb ? p.pb[i] : 0) + V3.prior_bat[i]; }));
    bowls.forEach((p) => V3.bowl_keys.forEach((k, i) => { sw[i] += (p.pw ? p.pw[i] : 0) + V3.prior_bowl[i]; }));
    const b = (k) => sb[BI[k]], w = (k) => sw[WI[k]];
    const kept = squad.reduce((s, p) => s + num((p.l26 || {})[team]), 0);
    return {
      v: { p_bat_sr: 100 * b('r') / b('b'), p_bound: 100 * b('bnd') / b('b'), p_pp_rr: 6 * b('ppr') / b('ppb'), p_pp_wl: 36 * b('ppo') / b('ppb'),
        p_mid_rr: 6 * b('midr') / b('midb'), p_mid_wl: 54 * b('mido') / b('midb'), p_dth_rr: 6 * b('dthr') / b('dthb'),
        p_dot: 100 * w('dots') / w('b'), p_econ: 6 * w('r') / w('b'), p_pp_wk: 36 * w('ppw') / w('ppb'), p_dth_econ: 6 * w('dthc') / w('dthb'),
        p_dth_dot: 100 * w('dthd') / w('dthb'), p_wk_per_m: 120 * w('wk') / w('b'), p_bowl_avg: w('r') / w('wk'), continuity: Math.min(1, kept / Math.max(1, num(lastTot))) },
      xii, bats, bowls,
    };
  }
  // context: every team's values, so one team's score can be found quickly when only its own numbers change
  function makeCtx(raws, teams) {
    const vals = {}; teams.forEach((t) => { vals[t.team] = Object.assign({}, raws[t.team].v, { h_win_pct: t.h_win_pct, h_run_diff: t.h_run_diff, h_close_win: t.h_close_win }); });
    return { vals, T: teams.map((t) => t.team), oth: {} };
  }
  function scoreOne(ctx, team, v) {
    const n = ctx.T.length;
    if (!ctx.oth[team]) { const o = {}; K.forEach((k) => { let s = 0, s2 = 0; ctx.T.forEach((t) => { if (t !== team) { const x = num(ctx.vals[t][k]); s += x; s2 += x * x; } }); o[k] = [s, s2]; }); ctx.oth[team] = o; }
    const me = ctx.vals[team], oth = ctx.oth[team], S = {};
    const c = v.continuity != null ? v.continuity : me.continuity; let tot = 0, ws = 0;
    K.forEach((k) => {
      const x = num(k in v ? v[k] : me[k]), s = oth[k][0] + x, s2 = oth[k][1] + x * x, m = s / n, sd = Math.sqrt(Math.max(0, (s2 - n * m * m) / (n - 1))) || 1;
      const sc = Math.max(0, Math.min(100, 50 + 15 * V3.signs[k] * (x - m) / sd)); S[k] = sc;
      const w = k.startsWith('h_') ? W[k] * c : k.startsWith('p_') ? W[k] * (1 + HW * (1 - c) / SW) : W[k]; tot += w * sc; ws += w;
    });
    return { s: tot / ws, S };
  }
  function rateAll(raws, teams) {
    const ctx = makeCtx(raws, teams), out = {};
    teams.forEach((t) => {
      const ctx1 = { vals: ctx.vals, T: ctx.T, oth: {} }, r = scoreOne(ctx1, t.team, {});
      const grp = (ks) => ks.reduce((a, k) => a + r.S[k] * W[k], 0) / ks.reduce((a, k) => a + W[k], 0);
      out[t.team] = { rating: r.s, S: r.S, batting: grp(V3.bat), bowling: grp(V3.bowl), record: grp(V3.rec), continuity: ctx.vals[t.team].continuity, vals: ctx.vals[t.team] };
    });
    return out;
  }
  // Who a buy can replace: a weaker player of his own type (by batting or bowling index), or across types only the weakest specialist.
  // Captains always play, the XII keeps at least 6 genuine bowlers, and an overseas buy for a full overseas quota only replaces an overseas player.
  const typeIdx = (p, bowl) => num(bowl ? p.bowl_idx : p.bat_idx);
  function swapOuts(xii, cand) {
    const osFull = cand.overseas && xii.filter((q) => q.overseas).length >= 4;
    const cb = isB(cand), nb = xii.filter(isB).length, free = xii.filter((q) => !CAPTAINS.has(q.player) && (!osFull || q.overseas));
    const same = free.filter((q) => isB(q) === cb && typeIdx(q, cb) < typeIdx(cand, cb));
    const other = free.filter((q) => isB(q) !== cb && (cb ? bballs(q) < 30 : balls(q) < 60)).sort((x, y) => typeIdx(x, !cb) - typeIdx(y, !cb))[0];
    const okCount = (q) => nb - (isB(q) ? 1 : 0) + (cb ? 1 : 0) >= Math.min(6, nb);
    return same.concat(other && num(other.rating) < num(cand.rating) ? [other] : []).filter(okCount);
  }
  // best line-up with one more player; returns null if he cannot get in
  function bestWith(ctx, t, xii, squad, cand) {
    const os = xii.filter((p) => p.overseas).length, opts = [];
    if (xii.length < 12 && (!cand.overseas || os < 4)) opts.push([xii.concat([cand]), '']);
    swapOuts(xii, cand).forEach((q) => { if (!cand.overseas || q.overseas || os < 4) opts.push([xii.map((x) => (x === q ? cand : x)), q.player]); });
    let best = null;
    opts.forEach(([x, out]) => { const r = raw(t.team, t.l26_tot, squad, x); const o = scoreOne(ctx, t.team, r.v); if (!best || o.s > best.s) best = { s: o.s, S: o.S, out, r }; });
    return best;
  }
  function soldMap(sales) { const m = new Map(); (sales || []).slice().sort((a, b) => String(a.at || '').localeCompare(String(b.at || ''))).forEach((s) => { if (s.player && s.team) m.set(s.player, s); }); return m; }
  function rosters(players, sales) {
    const sold = soldMap(sales), by = {};
    players.forEach((p) => { const team = p.src === 'Retained' ? p.team : (sold.get(p.player) || {}).team; if (!team) return; (by[team] = by[team] || []).push(Object.assign(p, p.src === 'Retained' ? { price: null, sold_at: '' } : { price: +sold.get(p.player).price, sold_at: sold.get(p.player).at || '' })); });
    return by;
  }
  // XIIs. Automatic: retained players by usage (as in the Sheet). Custom: the 12 a user picked on the Team analysis page,
  // topped up by usage if any of them has left the squad. Then each auction buy not yet considered (for a custom XII, those
  // bought after it was saved) is tried in, and kept only if he makes the team better.
  let LINEUPS = {};
  function setLineups(map) { LINEUPS = {}; Object.entries(map || {}).forEach(([t, v]) => { if (v && Array.isArray(v.players) && v.players.length) LINEUPS[t] = { players: v.players.slice(0, 12), at: v.at || '', by: v.by || '' }; }); }
  function fill(xii, pool) {
    let os = xii.filter((p) => p.overseas).length;
    pool.slice().sort((a, b) => useOf(b) - useOf(a)).forEach((p) => { if (xii.length >= 12 || xii.includes(p) || (p.overseas && os >= 4)) return; xii.push(p); os += p.overseas ? 1 : 0; });
    return xii;
  }
  function lineups(R, teams, ov) {
    ov = ov || LINEUPS;
    const base = {}, cust = {};
    teams.forEach((t) => {
      const ro = R[t.team] || [], c = ov[t.team];
      if (c) { const by = new Map(ro.map((p) => [p.player, p])); cust[t.team] = c; base[t.team] = raw(t.team, t.l26_tot, ro, fill(c.players.map((n) => by.get(n)).filter(Boolean), ro.filter((p) => p.src !== 'Auction'))); }
      else base[t.team] = raw(t.team, t.l26_tot, ro, byUse(ro.filter((p) => p.src !== 'Auction')));
    });
    const ctx = makeCtx(base, teams), out = {};
    teams.forEach((t) => {
      const ro = R[t.team] || [], c = cust[t.team]; let cur = base[t.team], cs = scoreOne(ctx, t.team, cur.v).s;
      ro.filter((p) => p.src === 'Auction' && !cur.xii.includes(p) && (!c || String(p.sold_at) > String(c.at))).sort((a, b) => useOf(b) - useOf(a))
        .forEach((b) => { const o = bestWith(ctx, t, cur.xii, ro, b); if (o && o.s > cs + 1e-9) { cur = o.r; cs = o.s; } });
      out[t.team] = Object.assign(cur, { custom: c || null });
    });
    return out;
  }
  function money(t, roster) {
    const bought = roster.filter((p) => p.src === 'Auction'), spent = bought.reduce((s, p) => s + num(p.price), 0);
    const slots = num(t.slots) - bought.length, os = num(t.os_slots) - bought.filter((p) => p.overseas).length, purse = num(t.purse) - spent;
    return { bought, spent, slots, os, purse, room: purse - 0.3 * Math.max(0, slots - 1) };
  }

  const PLAYERS = (window.IPL.players || []).map(norm), TEAMS = window.IPL.teams || [];
  // ratings before any sale, for the "auction so far" change (cached per set of weights)
  const preCache = {};
  const preRates = (ov) => { ov = ov || LINEUPS; const k = JSON.stringify(W) + JSON.stringify(ov); if (!preCache[k]) { const R = rosters(PLAYERS.map((p) => Object.assign({}, p)), []); preCache[k] = rateAll(lineups(R, TEAMS, ov), TEAMS); } return preCache[k]; };
  let memo = { key: null, state: null };

  // Everything the pages show, for a given list of sales
  // opt.lineups: XIIs to use instead of the saved ones (for previews); opt.noGains: skip best buys (fast); opt.gainsFor: best buys for one team only
  function compute(sales, opt) {
    opt = opt || {};
    const ov = opt.lineups || LINEUPS;
    const key = JSON.stringify(W) + JSON.stringify(ov) + JSON.stringify((sales || []).map((s) => [s.player, s.team, s.price, s.at]));
    if (!opt.lineups && !opt.noGains && memo.key === key) return memo.state;
    const players = PLAYERS.map((p) => Object.assign({}, p)), sold = soldMap(sales), R = rosters(players, sales);
    const L = lineups(R, TEAMS, ov), rates = rateAll(L, TEAMS), ctx = makeCtx(L, TEAMS), pre = preRates(ov);
    const board = TEAMS.map((t) => {
      const r = rates[t.team], m = money(t, R[t.team] || []), ranked = SQUAD.slice().sort((x, y) => r.S[y] - r.S[x]);
      const row = { team: t.team, name: t.name, overall: r1(r.rating), change: r1(r.rating - pre[t.team].rating), batting: r1(r.batting), bowling: r1(r.bowling), record: r1(r.record),
        continuity: Math.round(100 * r.continuity), bought: m.bought.length, spent: r1(m.spent * 10) / 10, purse_left: Math.round(m.purse * 100) / 100, slots_left: m.slots, os_left: m.os, room: m.room,
        strengths: ranked.slice(0, 2), gaps: ranked.slice(-3).reverse(), S: r.S, vals: r.vals, win24: t.win24, win25: t.win25, win26: t.win26, purse0: t.purse, slots0: t.slots, os0: t.os_slots };
      return row;
    }).sort((a, b) => b.overall - a.overall);
    board.forEach((r, i) => { r.rank = i + 1; });
    const pool = players.filter((p) => p.src === 'Auction' && !sold.has(p.player));
    const gains = [];
    const gapsOf = Object.fromEntries(board.map((r) => [r.team, r.gaps]));
    if (!opt.noGains) TEAMS.forEach((t) => {
      if (opt.gainsFor && t.team !== opt.gainsFor) return;
      const ro = R[t.team] || [], m = money(t, ro); if (m.slots <= 0) return;
      const now = scoreOne(ctx, t.team, L[t.team].v);
      pool.forEach((p) => {
        if (p.overseas && m.os <= 0) return;
        const lo = num(p.mkt_lo) || num(p.base); if (lo > m.room) return;
        gains.push(gainRow(ctx, t, L[t.team], ro, p, now, m, gapsOf[t.team]));
      });
    });
    gains.sort((a, b) => b.gain - a.gain || num(b.p.rating) - num(a.p.rating));
    const totals = { sold: sold.size, spent: Math.round([...sold.values()].reduce((s, x) => s + num(x.price), 0) * 100) / 100, purse_left: Math.round(board.reduce((s, r) => s + r.purse_left, 0) * 100) / 100 };
    const state = { board, rosters: R, lineups: L, ctx, gains, totals, sold, players, pool };
    if (!opt.lineups && !opt.noGains && !opt.gainsFor) memo = { key, state };
    return state;
  }
  // gaps: the team's weakest squad components (in its current XII). gap = how much he lifts those, weighted like the rating (points on 0-100)
  function gainRow(ctx, t, L, ro, p, now, m, gaps) {
    // if he would not improve the XII he sits on the bench: no change to the rating
    let b = bestWith(ctx, t, L.xii, ro.concat([p]), p);
    if (!b || b.s <= now.s) {
      // on the bench he can still raise "side kept" if he played for this team in 2026
      const bench = raw(t.team, t.l26_tot, ro.concat([p]), L.xii), o = scoreOne(ctx, t.team, bench.v);
      b = o.s > now.s ? { s: o.s, S: o.S, out: '', bench: true } : { s: now.s, S: now.S, out: '' };
    }
    const gain = b.s - now.s; let fills = '', d = 0;
    SQUAD.forEach((k) => { const x = b.S[k] - now.S[k]; if (x > d + 0.05) { d = x; fills = V3.labels[k]; } });
    // a gap only counts as his if he is in the unit that makes that number: the top 7 batters for batting gaps, the 6 main bowlers for bowling ones
    const mine = (k) => b.r && (V3.bat.includes(k) ? b.r.bats : b.r.bowls).includes(p);
    const gw = (gaps || []).reduce((a, k) => a + W[k], 0) || 1;
    const gap = (gaps || []).reduce((a, k) => a + (mine(k) ? (b.S[k] - now.S[k]) * W[k] : 0), 0) / gw;
    const fixes = (gaps || []).filter((k) => mine(k) && b.S[k] - now.S[k] >= 1).map((k) => V3.labels[k]);
    return { team: t.team, player: p.player, p, gain: r1(gain), after: r1(b.s), gap: r1(gap), fixes, fills: gain > 0.05 ? (b.bench ? "Last season's side kept" : fills) : '', replaces: gain > 0.05 ? (b.bench ? 'bench (former player)' : b.out) : '', stretch: m ? num(p.mkt_hi) > m.room : false };
  }
  // For the compare page: a player's value to every team at a given price (ignores the likely-price band)
  function valueAcrossTeams(state, playerName, price) {
    const p = state.players.find((x) => x.player === playerName); if (!p) return [];
    return TEAMS.map((t) => {
      const ro = state.rosters[t.team] || [], m = money(t, ro), now = scoreOne(state.ctx, t.team, state.lineups[t.team].v);
      const g = gainRow(state.ctx, t, state.lineups[t.team], ro, p, now, null, (state.board.find((r) => r.team === t.team) || {}).gaps);
      const why = m.slots <= 0 ? 'No squad slot left' : p.overseas && m.os <= 0 ? 'No overseas slot left' : price > m.room ? `Over budget (can spend ₹${m.room.toFixed(2)} cr)` : '';
      return Object.assign(g, { can: !why, why, room: m.room, per_cr: price > 0 ? g.gain / price : 0 });
    }).sort((a, b) => (b.can - a.can) || b.gain - a.gain);
  }
  // Team ratings only (no best buys), under some other weights: for the Weights page preview
  function ratingsWith(sales, w) {
    const saved = Object.assign({}, W);
    try {
      setWeights(w);
      const R = rosters(PLAYERS.map((p) => Object.assign({}, p)), sales), L = lineups(R, TEAMS), rates = rateAll(L, TEAMS);
      return TEAMS.map((t) => ({ team: t.team, name: t.name, overall: r1(rates[t.team].rating), batting: r1(rates[t.team].batting), bowling: r1(rates[t.team].bowling), record: r1(rates[t.team].record) }))
        .sort((a, b) => b.overall - a.overall).map((r, i) => Object.assign(r, { rank: i + 1 }));
    } finally { setWeights(saved); }
  }
  // One team with a different XII (names), all else as saved: for the XII editor
  // withGains: also work out that team's best buys for the edited XII
  function previewXII(sales, team, names, withGains) { return compute(sales, Object.assign({ lineups: Object.assign({}, LINEUPS, { [team]: { players: names.slice(0, 12), at: '9999' } }) }, withGains ? { gainsFor: team } : { noGains: true })); }
  function autoXII(sales, team) { const ov = Object.assign({}, LINEUPS); delete ov[team]; return compute(sales, { lineups: ov, noGains: true }).lineups[team].xii.map((p) => p.player); }
  window.Engine = { V3, DEFAULTS, setWeights, setLineups, lineupsMap: () => JSON.parse(JSON.stringify(LINEUPS)), previewXII, autoXII, weights: () => Object.assign({}, W), ratingsWith, compute, valueAcrossTeams, isB, balls, bballs, num, r1, TEAMS, PLAYERS, CAPTAINS };
})();
