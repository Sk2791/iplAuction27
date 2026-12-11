/* Sales store, shared by every page.
   Local mode (no Firebase config): sales live in this browser and sync across its tabs.
   Shared mode (Firebase configured): one live list in Firestore, readable only by approved Google accounts and
   writable only by admins. Who is approved is kept in the database (roles/<user id>), never in this code, and no
   email address or name is stored with any record. Everything read from the database is checked before use. */
(function () {
  const CFG = window.APP_CONFIG || {}, ROOM = /^[a-z0-9-]{1,40}$/i.test(CFG.room || '') ? CFG.room : 'ipl2027';
  const KEY = 'ipl2027-auction-sales-v1', CACHE = 'ipl2027-shared-cache-' + ROOM;
  const listeners = [], statusListeners = [];
  const readLS = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const dropLS = (...ks) => ks.forEach((k) => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } });
  const shared = !!(CFG.firebase && CFG.firebase.apiKey && CFG.firebase.projectId);

  // ---------- checks on anything that comes from storage, the database or an imported file ----------
  const TEAMS = new Set(Engine.TEAMS.map((t) => t.team));
  const AUCTION = new Set(Engine.PLAYERS.filter((p) => p.src === 'Auction').map((p) => p.player));
  const ALL = new Set(Engine.PLAYERS.map((p) => p.player));
  const isoOk = (s) => typeof s === 'string' && s.length <= 40 && !isNaN(Date.parse(s));
  const cleanSale = (x, id) => {
    if (!x || typeof x !== 'object') return null;
    const price = Number(x.price);
    if (!AUCTION.has(x.player) || !TEAMS.has(x.team) || !(price >= 0.2 && price <= 50)) return null;
    return { id: String(id || x.id || '').slice(0, 40), player: x.player, team: x.team, price: Math.round(price * 100) / 100, at: isoOk(x.at) ? x.at : '' };
  };
  const cleanSales = (list) => (Array.isArray(list) ? list : []).map((x) => cleanSale(x)).filter(Boolean).slice(0, 1000);
  const cleanWeights = (x) => {
    if (!x || typeof x !== 'object' || !x.weights || typeof x.weights !== 'object') return null;
    const w = {}; Object.keys(Engine.DEFAULTS).forEach((k) => { const v = Number(x.weights[k]); if (isFinite(v)) w[k] = Math.max(0, Math.min(30, v)); });
    return Object.keys(w).length ? { weights: w, at: isoOk(x.at) ? x.at : '' } : null;
  };
  const cleanLineups = (teams) => {
    const m = {};
    Object.entries(teams && typeof teams === 'object' ? teams : {}).forEach(([t, v]) => {
      if (!TEAMS.has(t) || !v || !Array.isArray(v.players)) return;
      const players = [...new Set(v.players.filter((n) => typeof n === 'string' && ALL.has(n)))].slice(0, 12);
      if (players.length) m[t] = { players, at: isoOk(v.at) ? v.at : '' };
    });
    return m;
  };

  let sales = cleanSales(shared ? readLS(CACHE, []) : readLS(KEY, []));
  // rating weights: saved on the Weights page; applied before any page draws
  const WKEY = shared ? 'ipl2027-shared-weights-' + ROOM : 'ipl2027-weights-v1';
  let wInfo = cleanWeights(readLS(WKEY, null));   // { weights, at } or null = defaults
  const applyW = () => Engine.setWeights(wInfo && wInfo.weights ? wInfo.weights : Engine.DEFAULTS);
  applyW();
  // custom XIIs chosen on the Team analysis page: { CSK: { players: [...12 names], at }, ... }
  const LKEY = shared ? 'ipl2027-shared-lineups-' + ROOM : 'ipl2027-lineups-v1';
  let lineupsMap = cleanLineups(readLS(LKEY, {}));
  const applyL = () => Engine.setLineups(lineupsMap);
  applyL();
  // role: 'admin' (can change things), 'viewer' (can see the live auction) or null
  const status = { mode: shared ? 'shared' : 'local', state: shared ? 'connecting' : 'ready', user: null, role: null, admin: false, viewer: !shared, error: '' };
  const emit = () => listeners.forEach((fn) => { try { fn(sales.slice()); } catch (e) { console.error(e); } });
  const emitStatus = () => { status.admin = status.role === 'admin' || !shared; status.viewer = !shared || status.role === 'admin' || status.role === 'viewer'; statusListeners.forEach((fn) => { try { fn(Object.assign({}, status)); } catch (e) { console.error(e); } }); };
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const csvCell = (v) => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const parseLine = (l) => { const out = []; let cur = '', q = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (c === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out; };

  // ---------- backends ----------
  const local = {
    async add(row) { sales.push(row); if (!writeLS(KEY, sales)) throw new Error('Your browser blocked saving (private mode?).'); emit(); },
    async remove(id) { sales = sales.filter((s) => s.id !== id); writeLS(KEY, sales); emit(); },
    async replaceAll(list) { sales = list; writeLS(KEY, sales); emit(); },
    async saveWeights(info) { wInfo = info; if (!writeLS(WKEY, info)) throw new Error('Your browser blocked saving (private mode?).'); applyW(); emit(); },
    async saveLineup(team, entry) { const m = Object.assign({}, lineupsMap); if (entry) m[team] = entry; else delete m[team]; lineupsMap = m; if (!writeLS(LKEY, m)) throw new Error('Your browser blocked saving (private mode?).'); applyL(); emit(); },
  };
  window.addEventListener('storage', (e) => {
    if (shared) return;
    if (e.key === KEY) { sales = cleanSales(readLS(KEY, [])); emit(); }
    if (e.key === WKEY) { wInfo = cleanWeights(readLS(WKEY, null)); applyW(); emit(); }
    if (e.key === LKEY) { lineupsMap = cleanLineups(readLS(LKEY, {})); applyL(); emit(); }
  });

  let fb = null, col = null, meta = null, xiiDoc = null, subs = [];
  const sale = (r) => ({ player: r.player, team: r.team, price: r.price, at: r.at });   // the only fields ever stored
  const remote = {
    need() { if (!fb) throw new Error('Not connected to the shared auction yet.'); if (!status.user) throw new Error('Sign in with Google first.'); if (status.role !== 'admin') throw new Error('This account can view the auction but not change it.'); },
    async add(row) { remote.need(); await col.doc(row.id).set(sale(row)); },
    async remove(id) { remote.need(); await col.doc(String(id).slice(0, 40)).delete(); },
    async replaceAll(list) {
      remote.need();
      const snap = await col.get(), ops = [];
      snap.forEach((d) => ops.push(['del', d.ref]));
      list.forEach((r) => ops.push(['set', col.doc(r.id), sale(r)]));
      for (let i = 0; i < ops.length; i += 400) { const b = fb.firestore().batch(); ops.slice(i, i + 400).forEach(([op, ref, data]) => (op === 'del' ? b.delete(ref) : b.set(ref, data))); await b.commit(); }
    },
    async saveWeights(info) { remote.need(); await meta.set({ weights: info.weights, at: info.at }); },
    async saveLineup(team, entry) { remote.need(); await xiiDoc.set({ teams: { [team]: entry ? { players: entry.players, at: entry.at } : null } }, { merge: true }); },
  };
  const backend = () => (shared ? remote : local);
  const friendly = (e) => {
    const m = String((e && (e.code || e.message)) || e);
    if (/permission/i.test(m)) return status.user ? 'Not allowed: this Google account has not been approved for this auction (or can only view it).' : 'Sign in with an approved Google account to see and change the live auction.';
    if (/popup/i.test(m)) return 'The sign-in window was closed or blocked. Allow pop-ups for this site and try again.';
    if (/unauthorized-domain/i.test(m)) return 'This website address is not yet allowed in Firebase: add it under Authentication → Settings → Authorized domains.';
    return e && e.message ? String(e.message).slice(0, 200) : m.slice(0, 200);
  };

  // live entries are only kept while an approved account is signed in; signing out wipes this browser's copy
  const forget = () => {
    subs.forEach((u) => { try { u(); } catch (e) { /* ignore */ } }); subs = [];
    sales = []; wInfo = null; lineupsMap = {}; dropLS(CACHE, WKEY, LKEY);
    applyW(); applyL(); emit();
  };
  const listen = () => {
    subs.push(xiiDoc.onSnapshot((d) => {
      lineupsMap = cleanLineups(d.exists ? (d.data() || {}).teams : {}); writeLS(LKEY, lineupsMap); applyL(); emit();
    }, () => { /* keep the last XIIs */ }));
    subs.push(meta.onSnapshot((d) => {
      wInfo = cleanWeights(d.exists ? d.data() : null); writeLS(WKEY, wInfo); applyW(); emit();
    }, () => { /* keep the last weights */ }));
    subs.push(col.onSnapshot((snap) => {
      const list = []; snap.forEach((d) => { const s = cleanSale(d.data(), d.id); if (s) list.push(s); });
      sales = list; writeLS(CACHE, sales); status.state = 'live'; status.error = ''; emit(); emitStatus();
    }, (err) => { status.state = 'error'; status.error = friendly(err); emitStatus(); }));
  };
  // records saved by earlier versions carried the saver's email: an admin's browser rewrites them without it
  async function scrubOld() {
    try {
      const snap = await col.get(), b = fb.firestore().batch(); let n = 0;
      snap.forEach((d) => { const x = d.data() || {}, s = cleanSale(x, d.id); if (!s) { b.delete(d.ref); n++; } else if (Object.keys(x).some((k) => !['player', 'team', 'price', 'at'].includes(k))) { b.set(d.ref, sale(s)); n++; } });
      const w = await meta.get(); if (w.exists && Object.keys(w.data() || {}).some((k) => !['weights', 'at'].includes(k))) { const c = cleanWeights(w.data()); if (c) b.set(meta, c); else b.delete(meta); n++; }
      const l = await xiiDoc.get();
      if (l.exists && JSON.stringify(l.data() || {}).includes('"by"')) { b.set(xiiDoc, { teams: cleanLineups((l.data() || {}).teams) }); n++; }
      if (n) await b.commit();
    } catch (e) { console.warn('Could not tidy old records', e && e.code); }
  }

  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.crossOrigin = 'anonymous'; s.onload = res; s.onerror = () => rej(new Error('Could not load the sign-in service.')); document.head.appendChild(s); }); }
  async function connect() {
    try {
      const v = '10.12.2', base = `https://www.gstatic.com/firebasejs/${v}/`;
      await loadScript(base + 'firebase-app-compat.js');
      await Promise.all([loadScript(base + 'firebase-auth-compat.js'), loadScript(base + 'firebase-firestore-compat.js')]);
      fb = window.firebase; fb.initializeApp(CFG.firebase);
      const db = fb.firestore(), room = db.collection('auctions').doc(ROOM);
      col = room.collection('sales'); meta = room.collection('meta').doc('settings'); xiiDoc = room.collection('meta').doc('lineups');
      fb.auth().onAuthStateChanged(async (u) => {
        forget();
        status.user = u ? { name: String(u.displayName || '').split(' ')[0].slice(0, 30), uid: u.uid } : null;
        status.role = null; status.state = u ? 'checking' : 'signed-out'; status.error = ''; emitStatus();
        if (!u) return;
        try {
          const r = await db.collection('roles').doc(u.uid).get();
          const role = r.exists ? (r.data() || {}).role : null;
          status.role = role === 'admin' || role === 'viewer' ? role : null;
        } catch (e) { status.role = null; }
        if (!status.role) { status.state = 'not-approved'; emitStatus(); return; }
        status.state = 'connecting'; emitStatus(); listen();
        if (status.role === 'admin') scrubOld();
      });
    } catch (e) { status.state = 'error'; status.error = friendly(e); emitStatus(); }
  }
  if (shared) { dropLS(CACHE, WKEY, LKEY); sales = []; wInfo = null; lineupsMap = {}; applyW(); applyL(); connect(); }

  const stamp = () => new Date().toISOString();
  window.Store = {
    all: () => sales.slice(),
    onChange: (fn) => listeners.push(fn),
    status: () => Object.assign({}, status),
    onStatus: (fn) => { statusListeners.push(fn); fn(Object.assign({}, status)); },
    async add(row) {
      try { const s = cleanSale(Object.assign({ id: newId(), at: stamp() }, row)); if (!s) throw new Error('That sale is not valid: pick a player from the auction list, a team, and a price between ₹0.2 and ₹50 crore.'); await backend().add(s); return { ok: true }; }
      catch (e) { return { ok: false, error: friendly(e) }; }
    },
    async remove(id) { try { await backend().remove(id); return { ok: true }; } catch (e) { return { ok: false, error: friendly(e) }; } },
    async clear() { try { await backend().replaceAll([]); return { ok: true }; } catch (e) { return { ok: false, error: friendly(e) }; } },
    async replaceAll(list) { try { await backend().replaceAll(cleanSales(list)); return { ok: true }; } catch (e) { return { ok: false, error: friendly(e) }; } },
    weightsInfo: () => (wInfo ? Object.assign({}, wInfo) : null),
    lineup: (team) => (lineupsMap[team] ? Object.assign({}, lineupsMap[team]) : null),
    async saveLineup(team, players) {
      try {
        if (!TEAMS.has(team)) throw new Error('Unknown team.');
        const entry = players ? cleanLineups({ [team]: { players, at: stamp() } })[team] : null;
        if (players && !entry) throw new Error('That XII has no known players.');
        await backend().saveLineup(team, entry); return { ok: true };
      } catch (e) { return { ok: false, error: friendly(e) }; }
    },
    async saveWeights(weights) { try { const c = cleanWeights({ weights, at: stamp() }); if (!c) throw new Error('Those weights are not valid.'); await backend().saveWeights(c); return { ok: true }; } catch (e) { return { ok: false, error: friendly(e) }; } },
    async resetWeights() { try { await backend().saveWeights({ weights: Object.assign({}, Engine.DEFAULTS), at: stamp() }); return { ok: true }; } catch (e) { return { ok: false, error: friendly(e) }; } },
    async signIn() { try { if (!fb) throw new Error('Not connected yet.'); const p = new fb.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); await fb.auth().signInWithPopup(p); return { ok: true }; } catch (e) { return { ok: false, error: friendly(e) }; } },
    async signOut() { if (fb) await fb.auth().signOut(); },
    exportCsv() {
      const rows = [['player', 'team', 'price_cr', 'time']].concat(sales.map((s) => [s.player, s.team, s.price, s.at]));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv' }));
      a.download = 'ipl2027-auction-sales.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    // only rows naming a player on the auction list, a known team and a sensible price are kept
    parseCsv(text) {
      return String(text).slice(0, 500000).split(/\r?\n/).filter((l) => l.trim()).slice(1, 1001).map(parseLine)
        .map((c, i) => cleanSale({ player: (c[0] || '').trim(), team: (c[1] || '').trim().toUpperCase(), price: +c[2], at: isoOk((c[3] || '').trim()) ? c[3].trim() : new Date(Date.now() + i).toISOString() }, 'imp' + Date.now().toString(36) + i))
        .filter(Boolean);
    },
  };
})();
