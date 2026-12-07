/* Nail Hub: clients, bookings and a simple dashboard for a home nail studio.
   Plain JavaScript, no build step. Data lives on this device:
   - localStorage key "nail-hub-v1" holds everything except photo images
   - IndexedDB database "nail-hub" holds the photos (they're too big for localStorage)
   My Planner shares this web address's storage, so every key here starts with "nail-hub". */
(() => {
  'use strict';

  const KEY = 'nail-hub-v1';
  const DAY = 86400000;
  const INFILL_DAYS = 21; // regulars come back every 3 weeks
  const TAX_RATE = 0.25; // set aside for tax and ACC (confirm the exact rate with an accountant)

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const te = new TextEncoder();
  const td = new TextDecoder();

  /* ================= Dates and numbers ================= */
  const pad = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const todayKey = () => keyOf(new Date());
  const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
  const daysBetween = (a, b) => Math.round((parseKey(b) - parseKey(a)) / DAY);
  const weekStart = (k) => { const d = parseKey(k); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return keyOf(d); }; // Monday
  const fmtDay = (k) => parseKey(k).toLocaleDateString('en-NZ', { weekday: 'short', day: 'numeric', month: 'short' });
  const fmtDayLong = (k) => parseKey(k).toLocaleDateString('en-NZ', { weekday: 'long', day: 'numeric', month: 'long' });
  const toMins = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const fromMins = (x) => `${pad(Math.floor(x / 60) % 24)}:${pad(x % 60)}`;
  const nowMins = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  function fmtTime(t) {
    if (!t) return '';
    let [h, m] = t.split(':').map(Number);
    const ap = h >= 12 ? 'pm' : 'am';
    h = h % 12 || 12;
    return m ? `${h}:${pad(m)}${ap}` : `${h}${ap}`;
  }
  function fmtDur(m) {
    m = Math.round(m);
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? `${h} hr ${r} min` : `${h} hr`;
  }
  function relDay(k) {
    const d = daysBetween(todayKey(), k);
    if (d === 0) return 'Today';
    if (d === 1) return 'Tomorrow';
    if (d === -1) return 'Yesterday';
    return fmtDay(k);
  }
  const money = (n) => '$' + (Math.round(n * 100) / 100).toLocaleString('en-NZ', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '';
  const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

  /* ================= Phases (from the growth plan) ================= */
  const PHASES = [
    { n: 1, name: 'Training', when: 'Now until I\'m qualified', weekly: 150, cap: 3,
      focus: ['Grow from 1 to 2–3 clients a week at $50', 'Ask every client if she\'d keep coming at full price', 'Post 3 times a week: 2 Reels and 1 photo post'] },
    { n: 2, name: 'Launch', when: 'First 6 months after qualifying', weekly: 350, cap: 6,
      focus: ['Builder gel at $65–75, with art charged separately', 'Take deposits', 'Rebook each client before she leaves'] },
    { n: 3, name: 'Growing', when: 'Months 6–18', weekly: 770, cap: 12,
      focus: ['Raise prices by $5–10 once there\'s a waitlist', 'Only cut job hours after nail income matches job income for 3 months in a row'] },
    { n: 4, name: 'Scaling', when: 'Year 2–3 onwards', weekly: 770, cap: 12,
      focus: ['Second chair: rent out or hire', 'Teach builder gel one-on-one', 'Test small product drops'] },
  ];

  const DEFAULT_SERVICES = () => [
    { id: 'svc-simple', name: 'Simple set (training)', kind: 'simple', price: 50, mins: 105 },
    { id: 'svc-detailed', name: 'Detailed set (training)', kind: 'detailed', price: 50, mins: 270 },
  ];

  const LOOKS = {
    clean: { label: '🤍 Clean girl', bg: '#f6f2ec', font: '' },
    soft: { label: '🌸 Soft pink', bg: '#fff7f9', font: '' },
    cherry: { label: '🍒 Cherry', bg: '#f7f1ec', font: 'Playfair+Display:wght@700;800' },
    matcha: { label: '🍵 Matcha', bg: '#f2f4ec', font: '' },
    y2k: { label: '🦋 Y2K', bg: '#f4f6fb', font: 'Unbounded:wght@600;700' },
    midnight: { label: '🖤 Midnight', bg: '#0e0d12', font: '' },
  };

  /* ================= State ================= */
  function normState(d) {
    d = d && typeof d === 'object' ? d : {};
    const arr = (x) => (Array.isArray(x) ? x : []);
    const services = arr(d.services).filter((s) => s && s.id && s.name);
    return {
      v: 1,
      look: LOOKS[d.look] ? d.look : 'clean',
      phase: [1, 2, 3, 4].includes(d.phase) ? d.phase : 1,
      phaseHistory: arr(d.phaseHistory),
      courseDone: !!d.courseDone,
      weekCap: Number(d.weekCap) > 0 ? Math.round(Number(d.weekCap)) : 3,
      services: services.length ? services : DEFAULT_SERVICES(),
      clients: arr(d.clients).filter((c) => c && c.id),
      appts: arr(d.appts).filter((a) => a && a.id),
      income: arr(d.income), // { id, date, amount, apptId, clientId } – feeds the Money module later
      speed: arr(d.speed), // { id, date, serviceId, kind, mins, apptId } – feeds the Speed tracker later
      photos: arr(d.photos), // { id, clientId, apptId, date, posted } – images are in IndexedDB; unposted ones are the content queue
      backup: { last: (d.backup && Number(d.backup.last)) || 0 },
    };
  }

  let state;
  try {
    const raw = localStorage.getItem(KEY);
    state = normState(raw ? JSON.parse(raw) : null);
  } catch (e) {
    try { localStorage.setItem(`${KEY}-rescue-${Date.now()}`, localStorage.getItem(KEY) || ''); } catch (_) { /* ignore */ }
    state = normState(null);
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { showToast('Your phone is out of space for this app. Make a backup soon.'); }
  }

  /* ================= Photo storage (IndexedDB) ================= */
  const photoDb = (() => {
    let dbp = null;
    function open() {
      if (!dbp) {
        dbp = new Promise((res, rej) => {
          const req = indexedDB.open('nail-hub', 1);
          req.onupgradeneeded = () => req.result.createObjectStore('photos');
          req.onsuccess = () => res(req.result);
          req.onerror = () => rej(req.error);
        });
      }
      return dbp;
    }
    async function tx(mode, fn) {
      const db = await open();
      return new Promise((res, rej) => {
        const t = db.transaction('photos', mode);
        const store = t.objectStore('photos');
        const r = fn(store);
        t.oncomplete = () => res(r && 'result' in r ? r.result : undefined);
        t.onerror = () => rej(t.error);
      });
    }
    return {
      put: (id, data) => tx('readwrite', (s) => s.put(data, id)),
      get: (id) => tx('readonly', (s) => s.get(id)),
      del: (id) => tx('readwrite', (s) => s.delete(id)),
      clear: () => tx('readwrite', (s) => s.clear()),
    };
  })();

  // Shrink a photo to a small JPEG so the phone doesn't fill up
  function shrinkImage(file, max = 1000, quality = 0.8) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        res(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Not an image')); };
      img.src = url;
    });
  }

  /* ================= Lookups and numbers ================= */
  const clientById = (id) => state.clients.find((c) => c.id === id);
  const serviceById = (id) => state.services.find((s) => s.id === id);
  const apptById = (id) => state.appts.find((a) => a.id === id);
  const apptMins = (a) => (a.status === 'done' && a.done ? a.done.mins : (serviceById(a.serviceId) || {}).mins || 90);
  const sortAppts = (list) => list.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  function isPastDue(a) {
    if (a.status !== 'booked') return false;
    const t = todayKey();
    if (a.date < t) return true;
    return a.date === t && toMins(a.time) + apptMins(a) <= nowMins();
  }

  function clientInfo(c) {
    const mine = state.appts.filter((a) => a.clientId === c.id);
    const done = sortAppts(mine.filter((a) => a.status === 'done'));
    const t = todayKey();
    const upcoming = sortAppts(mine.filter((a) => a.status === 'booked' && a.date >= t));
    const last = done.length ? done[done.length - 1].date : '';
    const recent = done.filter((a) => daysBetween(a.date, t) <= 90).length;
    return {
      visits: done.length,
      last,
      nextDue: last ? addDays(last, INFILL_DAYS) : '',
      next: upcoming[0] || null,
      regular: recent >= 2,
      done,
    };
  }

  function weekNumbers(k = todayKey()) {
    const ws = weekStart(k);
    const we = addDays(ws, 6);
    const income = state.income.filter((i) => i.date >= ws && i.date <= we).reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const appts = state.appts.filter((a) => a.date >= ws && a.date <= we).length;
    return { income, appts, ws, we };
  }

  function rebookStats() {
    const t = todayKey();
    const done = state.appts.filter((a) => a.status === 'done' && daysBetween(a.date, t) <= 90);
    let yes = 0;
    done.forEach((a) => {
      const by = parseKey(a.date).getTime() + DAY; // booked before the end of that day
      if (state.appts.some((b) => b.id !== a.id && b.clientId === a.clientId && b.date > a.date && (b.rebookedFrom === a.id || (b.createdAt || 0) < by))) yes++;
    });
    return { yes, total: done.length, pct: done.length ? Math.round((yes / done.length) * 100) : null };
  }

  function simpleSetAverage(n = 3) {
    const list = state.speed.filter((s) => s.kind === 'simple').sort((a, b) => a.date.localeCompare(b.date)).slice(-n);
    if (!list.length) return null;
    return { avg: list.reduce((s, x) => s + x.mins, 0) / list.length, count: list.length };
  }

  const regularsCount = () => state.clients.filter((c) => clientInfo(c).regular).length;

  /* ================= Phase goals ================= */
  function phaseGoals() {
    const wk = weekNumbers();
    const regs = regularsCount();
    const rb = rebookStats();
    if (state.phase === 1) {
      const sp = simpleSetAverage(3);
      const photoSets = new Set(state.photos.map((p) => p.apptId || p.id)).size;
      const yes = state.clients.filter((c) => c.fullPrice === 'yes').length;
      return [
        { id: 'course', label: 'Finish my course', met: state.courseDone, sub: state.courseDone ? 'All 10 modules done' : 'Tap here when all 10 modules are done', tap: true },
        { label: 'Simple set under 90 minutes', met: !!sp && sp.count >= 3 && sp.avg < 90, sub: sp ? `Last ${sp.count === 1 ? 'simple set' : `${sp.count} simple sets`}: ${fmtDur(sp.avg)}${sp.count > 1 ? ' on average' : ''}` : 'No simple sets timed yet' },
        { label: '20+ sets photographed', met: photoSets >= 20, sub: `${photoSets} of 20 so far` },
        { label: '5+ clients who\'d keep coming at full price', met: yes >= 5, sub: `${yes} of 5 have said yes` },
      ];
    }
    if (state.phase === 2) {
      return [
        { label: 'About 5 appointments a week', met: wk.appts >= 5, sub: `This week: ${wk.appts}` },
        { label: 'About $350 a week', met: wk.income >= 350, sub: `This week: ${money(wk.income)}` },
        { label: 'About 15 regulars', met: regs >= 15, sub: `Now: ${regs}` },
        { label: 'Rebook every client before she leaves', met: rb.pct !== null && rb.pct >= 80, sub: rb.pct === null ? 'No sets in the last 3 months' : `Rebooking rate: ${rb.pct}%` },
      ];
    }
    if (state.phase === 3) {
      return [
        { label: 'About 11 appointments a week', met: wk.appts >= 11, sub: `This week: ${wk.appts}` },
        { label: 'About $770 a week', met: wk.income >= 770, sub: `This week: ${money(wk.income)}` },
        { label: '30–35 regulars', met: regs >= 30, sub: `Now: ${regs}` },
      ];
    }
    return [
      { label: 'Second chair', met: false, sub: 'Rent out or hire' },
      { label: 'Teach builder gel one-on-one', met: false, sub: '' },
      { label: 'Test small product drops', met: false, sub: 'Aftercare kits or press-ons' },
    ];
  }

  /* ================= Views ================= */
  const TITLES = { home: 'Home', bookings: 'Bookings', clients: 'Clients' };
  let view = 'home';

  function setView(v) {
    view = v;
    $$('.view').forEach((s) => s.classList.toggle('is-active', s.id === `view-${v}`));
    $$('.tab').forEach((t) => {
      const on = t.dataset.view === v;
      t.classList.toggle('is-active', on);
      if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
    $('#screen-title').textContent = TITLES[v];
    window.scrollTo(0, 0);
    render();
  }

  function render() {
    $('#eyebrow').textContent = new Date().toLocaleDateString('en-NZ', { weekday: 'long', day: 'numeric', month: 'long' });
    if (view === 'home') renderHome();
    if (view === 'bookings') renderBookings();
    if (view === 'clients') renderClients();
  }

  function apptRow(a, { showDay = true } = {}) {
    const c = clientById(a.clientId) || { name: 'Client' };
    const s = serviceById(a.serviceId) || { name: 'Set' };
    return `<button class="row-card" type="button" data-act="open-appt" data-id="${a.id}">
      <span class="time-pill">${showDay ? `${esc(relDay(a.date))}<br>` : ''}${esc(fmtTime(a.time))}</span>
      <span class="row-main"><span class="row-title">${esc(c.name)}</span><span class="row-meta">${esc(s.name)}</span></span>
      ${a.deposit ? '<span class="badge ok">Deposit</span>' : ''}
    </button>`;
  }

  function renderHome() {
    const ph = PHASES[state.phase - 1];
    const wk = weekNumbers();
    const pct = Math.min(100, (wk.income / ph.weekly) * 100);
    const t = todayKey();
    const toFinish = sortAppts(state.appts.filter(isPastDue));
    const upcoming = sortAppts(state.appts.filter((a) => a.status === 'booked' && !isPastDue(a) && a.date >= t)).slice(0, 3);
    const regs = regularsCount();
    const rb = rebookStats();
    const sp = simpleSetAverage(5);
    const photoCount = state.photos.length;
    const queue = state.photos.filter((p) => !p.posted).length;

    const due = state.clients
      .map((c) => ({ c, info: clientInfo(c) }))
      .filter(({ info }) => info.nextDue && !info.next && daysBetween(t, info.nextDue) <= 7)
      .sort((a, b) => a.info.nextDue.localeCompare(b.info.nextDue));

    const goals = phaseGoals();
    const allMet = goals.every((g) => g.met);
    const next = PHASES[state.phase];
    const needBackup = state.clients.length > 0 && (!state.backup.last || Date.now() - state.backup.last > 7 * DAY);

    let h = `<div class="hero">
      <p class="phase-label">Phase ${ph.n} of 4</p>
      <h2>${esc(ph.name)}</h2>
      <p class="big">${money(wk.income)} of ${money(ph.weekly)} this week</p>
      <div class="progress" role="progressbar" aria-label="This week's income" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><i style="width:${pct}%"></i></div>
      <p class="line">Put aside ${money(wk.income * TAX_RATE)} for tax and ACC</p>
      <p class="line">${wk.appts} of ${state.weekCap} appointments this week</p>
    </div>`;

    if (!state.clients.length) {
      h += `<div class="card soft">
        <h2>Welcome to your Nail Hub 💅</h2>
        <p>Start by adding your first client. Then book her in with the + Book button.</p>
        <button class="btn primary wide" type="button" data-act="new-client">Add my first client</button>
      </div>`;
    }

    if (toFinish.length) {
      h += `<div class="card warn"><h2>Finish these sets</h2><p class="small">Tap one to enter the time and payment.</p><div class="list">${toFinish.map((a) => apptRow(a)).join('')}</div></div>`;
    }

    h += `<div class="card"><div class="card-head"><h2>Coming up</h2><button class="link-btn" type="button" data-go="bookings">See all</button></div>
      ${upcoming.length ? `<div class="list">${upcoming.map((a) => apptRow(a)).join('')}</div>` : '<p class="empty">Nothing booked yet.</p>'}
    </div>`;

    h += `<div class="stats">
      <div class="stat"><b>${regs}</b><span>Regulars</span><small>2+ visits in 3 months</small></div>
      <div class="stat"><b>${rb.pct === null ? '–' : `${rb.pct}%`}</b><span>Rebooked before leaving</span><small>${rb.total ? `${rb.yes} of ${rb.total} sets` : 'No sets yet'}</small></div>
      <div class="stat${sp && sp.avg < 90 ? ' good' : ''}"><b>${sp ? fmtDur(sp.avg) : '–'}</b><span>Average simple set</span><small>Goal: under 1 hr 30 min</small></div>
      <div class="stat"><b>${photoCount}</b><span>Set photos</span><small>${queue} waiting to post</small></div>
    </div>`;

    h += `<div class="card"><h2>Infills due soon</h2>${due.length ? `<div class="list">${due.map(({ c, info }) => {
      const d = daysBetween(t, info.nextDue);
      const when = d < 0 ? `Overdue by ${-d} day${d === -1 ? '' : 's'}` : d === 0 ? 'Due today' : `Due ${relDay(info.nextDue)}`;
      return `<div class="row-card">
        <span class="avatar" aria-hidden="true">${esc(initials(c.name))}</span>
        <span class="row-main"><span class="row-title">${esc(c.name)}</span><span class="row-meta">${esc(when)}</span></span>
        <button class="btn ghost" type="button" data-act="message" data-id="${c.id}" data-kind="due" aria-label="Message ${esc(c.name)}" style="min-height:48px;padding:0 14px">💬</button>
        <button class="btn primary" type="button" data-act="book-client" data-id="${c.id}" style="min-height:48px;padding:0 14px">Book</button>
      </div>`;
    }).join('')}</div>` : '<p class="empty">No one is due in the next week.</p>'}</div>`;

    h += `<div class="card soft"><h2>Phase ${ph.n} goals</h2>
      ${goals.map((g) => {
        const inner = `<span class="tick" aria-hidden="true">${g.met ? '✓' : ''}</span><span class="goal-text"><b>${esc(g.label)}</b>${g.sub ? `<span>${esc(g.sub)}</span>` : ''}</span>`;
        return g.tap
          ? `<button class="goal${g.met ? ' is-met' : ''}" type="button" data-act="toggle-course" aria-pressed="${g.met}">${inner}</button>`
          : `<div class="goal${g.met ? ' is-met' : ''}">${inner}</div>`;
      }).join('')}
      ${ph.focus.length ? `<h3 style="margin-top:14px">Focus</h3>${ph.focus.map((f) => `<p class="small" style="margin:4px 0">${esc(f)}</p>`).join('')}` : ''}
      ${next ? `<button class="btn ${allMet ? 'primary' : 'ghost'} wide" type="button" data-act="next-phase">${allMet ? '🎉 ' : ''}Move to Phase ${next.n}: ${esc(next.name)}</button>` : ''}
    </div>`;

    if (needBackup) {
      h += `<div class="card"><h2>Time for a backup</h2><p>${state.backup.last ? 'It\'s been over a week since your last backup.' : 'You haven\'t made a backup yet.'}</p><p class="small muted">If your phone is lost or the browser is cleared, a backup brings your clients back.</p><button class="btn ghost wide" type="button" data-act="settings" data-focus="backup">Make a backup</button></div>`;
    }

    $('#view-home').innerHTML = h;
  }

  let showPast = false;
  function apptCard(a) {
    const c = clientById(a.clientId) || { name: 'Client' };
    const s = serviceById(a.serviceId) || { name: 'Set' };
    const done = a.status === 'done';
    const end = fromMins(toMins(a.time) + apptMins(a));
    return `<div class="appt${done ? ' is-done' : ''}">
      <div class="appt-top">
        <span class="time-pill">${esc(fmtTime(a.time))}</span>
        <button class="row-main link-plain" type="button" data-act="open-client" data-id="${a.clientId}" style="border:none;background:none;text-align:left;padding:0">
          <span class="row-title">${esc(c.name)}</span>
          <span class="row-meta">${esc(s.name)}</span>
          <span class="row-meta">${done ? `Took ${esc(fmtDur(a.done.mins))}` : `Until about ${esc(fmtTime(end))}`}</span>
          ${done ? `<span class="row-meta">Paid ${esc(money(a.done.paid))}</span>` : ''}
        </button>
        ${done ? '<span class="badge ok">Done</span>' : a.deposit ? '<span class="badge ok">Deposit</span>' : '<span class="badge">No deposit</span>'}
      </div>
      ${a.note ? `<p class="small muted" style="margin:8px 0 0">${esc(a.note)}</p>` : ''}
      <div class="appt-actions">
        ${done ? `<button class="btn ghost" type="button" data-act="photo" data-id="${a.id}">📸 Add photo</button>` : `
          <button class="btn primary" type="button" data-act="mark-done" data-id="${a.id}">✓ Done</button>
          <a class="btn ghost" href="${esc(gcalUrl(a))}" target="_blank" rel="noopener" data-act="gcal" data-id="${a.id}">📅 ${a.gcal ? 'In calendar ✓' : 'Calendar'}</a>
          <button class="btn ghost" type="button" data-act="message" data-id="${a.clientId}" data-appt="${a.id}" data-kind="reminder" aria-label="Message ${esc(c.name)}">💬</button>
          <button class="btn ghost" type="button" data-act="edit-appt" data-id="${a.id}">Edit</button>`}
      </div>
    </div>`;
  }

  function renderBookings() {
    const t = todayKey();
    const toFinish = sortAppts(state.appts.filter(isPastDue));
    const upcoming = sortAppts(state.appts.filter((a) => a.status === 'booked' && !isPastDue(a) && a.date >= t));
    const past = sortAppts(state.appts.filter((a) => a.status === 'done')).reverse();
    let h = '';
    if (toFinish.length) {
      h += `<div class="card warn"><h2>To finish</h2><p class="small">Mark these done to log the payment and set time.</p><div class="list">${toFinish.map(apptCard).join('')}</div></div>`;
    }
    if (!upcoming.length) {
      h += '<div class="card"><p class="empty">Nothing booked yet. Tap + Book to add an appointment.</p></div>';
    } else {
      let day = '';
      upcoming.forEach((a) => {
        if (a.date !== day) {
          day = a.date;
          h += `<p class="day-head">${esc(daysBetween(t, day) <= 1 ? `${relDay(day)}, ${fmtDay(day)}` : fmtDayLong(day))}</p>`;
        }
        h += `<div style="margin-bottom:10px">${apptCard(a)}</div>`;
      });
    }
    if (past.length) {
      h += `<button class="btn ghost wide" type="button" data-act="toggle-past">${showPast ? 'Hide past sets' : `Show past sets (${past.length})`}</button>`;
      if (showPast) {
        let day = '';
        past.slice(0, 60).forEach((a) => {
          if (a.date !== day) { day = a.date; h += `<p class="day-head">${esc(fmtDayLong(day))}</p>`; }
          h += `<div style="margin-bottom:10px">${apptCard(a)}</div>`;
        });
      }
    }
    $('#view-bookings').innerHTML = h;
  }

  function renderClients() {
    const q = $('#client-search').value.trim().toLowerCase();
    const list = state.clients
      .filter((c) => !q || [c.name, c.phone, c.insta].join(' ').toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
    let h = `<button class="btn primary wide" type="button" data-act="new-client" style="margin:0 0 14px">+ Add a client</button>`;
    if (!state.clients.length) h += '<p class="empty">No clients yet.</p>';
    else if (!list.length) h += '<p class="empty">No one matches that search.</p>';
    h += `<div class="list">${list.map((c) => {
      const info = clientInfo(c);
      const line = info.next ? `Booked ${relDay(info.next.date)} at ${fmtTime(info.next.time)}` : info.nextDue ? `Next infill due ${relDay(info.nextDue)}` : 'No visits yet';
      return `<button class="row-card" type="button" data-act="open-client" data-id="${c.id}">
        <span class="avatar" aria-hidden="true">${esc(initials(c.name))}</span>
        <span class="row-main"><span class="row-title">${esc(c.name)}</span><span class="row-meta">${esc(line)}</span></span>
        ${info.regular ? '<span class="badge ok">Regular</span>' : ''}
      </button>`;
    }).join('')}</div>`;
    $('#client-list').innerHTML = h;
  }

  /* ================= Sheets ================= */
  const sheet = $('#sheet');
  function openSheet(html) {
    $('#sheet-content').innerHTML = html;
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop = 0;
    const first = $('#sheet-content [autofocus]');
    if (first) setTimeout(() => first.focus(), 50);
  }
  function closeSheet() { if (sheet.open) sheet.close(); }
  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });
  sheet.addEventListener('close', () => { $('#sheet-content').innerHTML = ''; render(); });

  // Swipe down on the handle to close
  (() => {
    let y0 = null;
    sheet.addEventListener('touchstart', (e) => { if (sheet.scrollTop <= 0 && e.target.closest('.sheet-handle, .sheet-title')) y0 = e.touches[0].clientY; }, { passive: true });
    sheet.addEventListener('touchend', (e) => { if (y0 !== null && e.changedTouches[0].clientY - y0 > 80) closeSheet(); y0 = null; });
  })();

  let toastTimer;
  function showToast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    // Inside an open sheet the toast must live in the sheet, or the sheet covers it
    const host = sheet.open ? sheet : document.body;
    if (el.parentNode !== host) host.appendChild(el);
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  /* ----- Client form ----- */
  const FULL_PRICE = [['', 'Not asked yet'], ['yes', 'Yes'], ['maybe', 'Not sure'], ['no', 'No']];

  function clientForm(c, after) {
    c = c || {};
    const notes = c.notes || {};
    openSheet(`<form id="client-form" novalidate>
      <h2 class="sheet-title" id="sheet-title">${c.id ? 'Edit client' : 'New client'}</h2>
      <label class="field"><span>Name</span><input name="name" type="text" value="${esc(c.name)}" autocomplete="off" autocapitalize="words" required ${c.id ? '' : 'autofocus'}></label>
      <label class="field"><span>Phone</span><input name="phone" type="tel" value="${esc(c.phone)}" autocomplete="off" inputmode="tel"></label>
      <label class="field"><span>Instagram (without the @)</span><input name="insta" type="text" value="${esc(c.insta)}" autocomplete="off" autocapitalize="none" spellcheck="false"></label>
      <p class="section-title">Nail notes</p>
      <div class="field-row">
        <label class="field"><span>Shape</span><input name="shape" type="text" value="${esc(notes.shape)}" placeholder="Almond"></label>
        <label class="field"><span>Length</span><input name="nlength" type="text" value="${esc(notes.length)}" placeholder="Short"></label>
      </div>
      <label class="field"><span>Sensitivities</span><input name="sensitive" type="text" value="${esc(notes.sensitive)}" placeholder="Sensitive skin oil, thin nails"></label>
      <label class="field"><span>Preferences</span><textarea name="prefs" rows="3" placeholder="Loves nudes and chrome">${esc(notes.prefs)}</textarea></label>
      <fieldset class="field"><legend>Would she keep coming at full price?</legend>
        <div class="chips" id="fp-chips">${FULL_PRICE.map(([v, l]) => `<button type="button" class="chip${(c.fullPrice || '') === v ? ' is-active' : ''}" data-fp="${v}" aria-pressed="${(c.fullPrice || '') === v}">${l}</button>`).join('')}</div>
      </fieldset>
      <p class="hint warn" id="client-err"></p>
      <div class="sheet-actions">
        <button class="btn ghost" type="button" data-act="close">Cancel</button>
        <button class="btn primary" type="submit">Save</button>
      </div>
      ${c.id ? `<button class="btn danger wide" type="button" data-act="delete-client" data-id="${c.id}">Delete client</button>` : ''}
    </form>`);
    let fp = c.fullPrice || '';
    $('#fp-chips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-fp]');
      if (!b) return;
      fp = b.dataset.fp;
      $$('#fp-chips .chip').forEach((x) => { x.classList.toggle('is-active', x === b); x.setAttribute('aria-pressed', x === b); });
    });
    $('#client-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target.elements;
      const name = f.name.value.trim();
      if (!name) { $('#client-err').textContent = 'Please add her name.'; f.name.focus(); return; }
      const data = {
        name,
        phone: f.phone.value.trim(),
        insta: f.insta.value.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, ''),
        notes: { shape: f.shape.value.trim(), length: f.nlength.value.trim(), sensitive: f.sensitive.value.trim(), prefs: f.prefs.value.trim() },
        fullPrice: fp,
      };
      let client = c.id ? clientById(c.id) : null;
      if (client) Object.assign(client, data);
      else { client = { id: uid(), createdAt: Date.now(), ...data }; state.clients.push(client); }
      save();
      showToast(c.id ? 'Saved' : `${firstName(name)} added`);
      if (after) after(client); else openClient(client.id);
    });
  }

  /* ----- Client details ----- */
  function openClient(id) {
    const c = clientById(id);
    if (!c) return;
    const info = clientInfo(c);
    const n = c.notes || {};
    const fpLabel = (FULL_PRICE.find(([v]) => v === (c.fullPrice || '')) || FULL_PRICE[0])[1];
    const photos = state.photos.filter((p) => p.clientId === id).sort((a, b) => b.date.localeCompare(a.date));
    const noteLines = [['Shape', n.shape], ['Length', n.length], ['Sensitivities', n.sensitive], ['Preferences', n.prefs]].filter(([, v]) => v);
    openSheet(`<h2 class="sheet-title" id="sheet-title">${esc(c.name)} ${info.regular ? '<span class="badge ok">Regular</span>' : ''}</h2>
      <div class="info-list">
        ${c.phone ? `<p>📞 <a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">${esc(c.phone)}</a></p>` : ''}
        ${c.insta ? `<p>📷 <a href="https://instagram.com/${esc(encodeURIComponent(c.insta))}" target="_blank" rel="noopener">@${esc(c.insta)}</a></p>` : ''}
        <p>Visits: ${info.visits}</p>
        ${info.last ? `<p>Last visit: ${esc(fmtDayLong(info.last))}</p>` : ''}
        ${info.next ? `<p>Next booking: ${esc(fmtDayLong(info.next.date))} at ${esc(fmtTime(info.next.time))}</p>` : info.nextDue ? `<p>Next infill due: ${esc(fmtDayLong(info.nextDue))}</p>` : ''}
        <p>Full price: ${esc(fpLabel)}</p>
      </div>
      <div class="sheet-actions" style="margin-top:0;margin-bottom:14px">
        <button class="btn primary" type="button" data-act="book-client" data-id="${c.id}">Book</button>
        <button class="btn ghost" type="button" data-act="message" data-id="${c.id}" data-kind="${info.next ? 'reminder' : 'due'}" ${info.next ? `data-appt="${info.next.id}"` : ''}>💬 Message</button>
      </div>
      ${noteLines.length ? `<div class="note-box">${noteLines.map(([k, v]) => `<b>${k}</b><p>${esc(v)}</p>`).join('')}</div>` : '<p class="empty">No nail notes yet.</p>'}
      <p class="section-title">Photos</p>
      ${photos.length ? `<div class="photos">${photos.map((p) => `<button class="photo" type="button" data-act="view-photo" data-id="${p.id}"><img alt="Set from ${esc(fmtDay(p.date))}" data-photo="${p.id}"><small>${esc(fmtDay(p.date))}</small></button>`).join('')}</div>` : '<p class="empty">No photos yet.</p>'}
      <button class="btn ghost wide" type="button" data-act="photo-client" data-id="${c.id}">📸 Add a photo</button>
      ${info.done.length ? `<p class="section-title">Past sets</p><div class="list">${info.done.slice().reverse().slice(0, 12).map((a) => {
        const s = serviceById(a.serviceId) || { name: 'Set' };
        return `<div class="row-card"><span class="row-main"><span class="row-title">${esc(fmtDay(a.date))}</span><span class="row-meta">${esc(s.name)}</span><span class="row-meta">${esc(fmtDur(a.done.mins))}</span><span class="row-meta">Paid ${esc(money(a.done.paid))}</span></span></div>`;
      }).join('')}</div>` : ''}
      <div class="sheet-actions">
        <button class="btn ghost" type="button" data-act="close">Close</button>
        <button class="btn ghost" type="button" data-act="edit-client" data-id="${c.id}">Edit</button>
      </div>`);
    loadPhotos();
  }

  async function loadPhotos() {
    for (const img of $$('#sheet-content img[data-photo]')) {
      try { const src = await photoDb.get(img.dataset.photo); if (src) img.src = src; } catch (e) { /* ignore */ }
    }
  }

  /* ----- Booking form ----- */
  function bookingForm({ appt, clientId, date, time, fromAppt } = {}) {
    if (!state.clients.length && !appt) {
      showToast('Add a client first');
      clientForm(null, (c) => bookingForm({ clientId: c.id }));
      return;
    }
    const a = appt || {};
    const cid = a.clientId || clientId || '';
    const svc = a.serviceId || (state.services[0] && state.services[0].id);
    const clients = state.clients.slice().sort((x, y) => x.name.localeCompare(y.name));
    openSheet(`<form id="book-form" novalidate>
      <h2 class="sheet-title" id="sheet-title">${a.id ? 'Edit booking' : fromAppt ? 'Book her next infill' : 'New booking'}</h2>
      <label class="field"><span>Client</span>
        <select name="client">
          ${cid ? '' : '<option value="" selected disabled>Choose a client</option>'}
          ${clients.map((c) => `<option value="${c.id}"${c.id === cid ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}
          <option value="__new">+ New client</option>
        </select>
      </label>
      <label class="field"><span>Service</span>
        <select name="service">${state.services.map((s) => `<option value="${s.id}"${s.id === svc ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
      </label>
      <div class="field-row">
        <label class="field"><span>Date</span><input name="date" type="date" value="${esc(a.date || date || todayKey())}" required></label>
        <label class="field"><span>Start</span><input name="time" type="time" value="${esc(a.time || time || '18:00')}" step="300" required></label>
      </div>
      <p class="hint" id="book-hint"></p>
      <label class="toggle-row"><span>Deposit paid</span><input name="deposit" type="checkbox"${a.deposit ? ' checked' : ''}></label>
      <label class="field"><span>Note (optional)</span><input name="note" type="text" value="${esc(a.note)}" placeholder="Wants French tips"></label>
      <p class="hint warn" id="book-err"></p>
      <div class="sheet-actions">
        <button class="btn ghost" type="button" data-act="close">Cancel</button>
        <button class="btn primary" type="submit">${a.id ? 'Save' : 'Book'}</button>
      </div>
      ${a.id ? `<button class="btn danger wide" type="button" data-act="delete-appt" data-id="${a.id}">Cancel this booking</button>` : ''}
    </form>`);
    const form = $('#book-form');
    const f = form.elements;

    function check() {
      const s = serviceById(f.service.value);
      const mins = s ? s.mins : 90;
      const start = toMins(f.time.value);
      const end = start + mins;
      const msgs = [`Takes about ${fmtDur(mins)}, until ${fmtTime(fromMins(end))}.`];
      let warn = false;
      const clash = state.appts.find((b) => b.id !== a.id && b.date === f.date.value && toMins(b.time) < end && toMins(b.time) + apptMins(b) > start);
      if (clash) { warn = true; msgs.push(`This overlaps ${firstName((clientById(clash.clientId) || {}).name) || 'another booking'} at ${fmtTime(clash.time)}.`); }
      if (f.date.value) {
        const ws = weekStart(f.date.value);
        const count = state.appts.filter((b) => b.id !== a.id && weekStart(b.date) === ws).length;
        if (count >= state.weekCap) { warn = true; msgs.push(`That week already has ${count} appointments. Your weekly cap is ${state.weekCap}, to avoid burnout.`); }
        if (f.date.value < todayKey()) msgs.push('This date is in the past.');
      }
      const hint = $('#book-hint');
      hint.innerHTML = msgs.map(esc).join('<br>');
      hint.classList.toggle('warn', warn);
    }
    ['service', 'date', 'time'].forEach((n) => f[n].addEventListener('input', check));
    f.client.addEventListener('change', () => {
      if (f.client.value !== '__new') return;
      const keep = { serviceId: f.service.value, date: f.date.value, time: f.time.value, deposit: f.deposit.checked, note: f.note.value };
      clientForm(null, (c) => bookingForm({ appt: a.id ? { ...a, ...keep, clientId: c.id } : null, clientId: c.id, date: keep.date, time: keep.time, fromAppt }));
    });
    check();

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const err = $('#book-err');
      if (!f.client.value || f.client.value === '__new') { err.textContent = 'Please choose a client.'; return; }
      if (!f.date.value || !f.time.value) { err.textContent = 'Please choose a date and time.'; return; }
      const data = { clientId: f.client.value, serviceId: f.service.value, date: f.date.value, time: f.time.value, deposit: f.deposit.checked, note: f.note.value.trim() };
      if (a.id) {
        const cur = apptById(a.id);
        if (cur) {
          if (cur.date !== data.date || cur.time !== data.time || cur.serviceId !== data.serviceId) cur.gcal = false; // calendar copy is now out of date
          Object.assign(cur, data);
        }
        save();
        showToast('Booking saved');
        if (cur && cur.gcal === false && cur.status === 'booked') booked(cur, true);
        else closeSheet();
        return;
      }
      const appt2 = { id: uid(), createdAt: Date.now(), status: 'booked', gcal: false, ...data };
      if (fromAppt) appt2.rebookedFrom = fromAppt;
      state.appts.push(appt2);
      save();
      booked(appt2);
    });
  }

  function booked(a, moved) {
    const c = clientById(a.clientId) || { name: 'Client' };
    openSheet(`<div class="result">
        <div class="big-emoji" aria-hidden="true">📅</div>
        <b id="sheet-title">${moved ? 'Booking moved' : `${esc(firstName(c.name))} is booked`}</b>
        <p>${esc(fmtDayLong(a.date))}</p>
        <p>${esc(fmtTime(a.time))}</p>
      </div>
      <a class="btn primary wide" href="${esc(gcalUrl(a))}" target="_blank" rel="noopener" data-act="gcal" data-id="${a.id}">📅 Add to Google Calendar</a>
      <p class="hint" style="margin-top:8px">${moved ? 'Delete the old event in Google Calendar, then add this one.' : 'Google Calendar opens with everything filled in. Tap Save there.'}</p>
      <button class="btn ghost wide" type="button" data-act="message" data-id="${a.clientId}" data-appt="${a.id}" data-kind="confirm">💬 Send her a confirmation</button>
      <button class="btn ghost wide" type="button" data-act="close">Done</button>`);
  }

  /* ----- Google Calendar link (adds an event with one tap, no sign-in needed) ----- */
  function gcalUrl(a) {
    const c = clientById(a.clientId) || { name: 'Client' };
    const s = serviceById(a.serviceId) || { name: 'Nails' };
    const start = toMins(a.time);
    const endTotal = start + apptMins(a);
    const endDate = addDays(a.date, Math.floor(endTotal / 1440));
    const stamp = (k, m) => `${k.replace(/-/g, '')}T${pad(Math.floor(m / 60) % 24)}${pad(m % 60)}00`;
    const details = [`Service: ${s.name}`, a.deposit ? 'Deposit paid' : 'No deposit yet', a.note ? `Note: ${a.note}` : '', 'Added from Nail Hub'].filter(Boolean).join('\n');
    const q = new URLSearchParams({
      action: 'TEMPLATE',
      text: `💅 ${c.name}: ${s.name}`,
      dates: `${stamp(a.date, start)}/${stamp(endDate, endTotal % 1440)}`,
      ctz: 'Pacific/Auckland',
      details,
    });
    return `https://calendar.google.com/calendar/render?${q.toString()}`;
  }

  /* ----- Appointment details ----- */
  function openAppt(id) {
    const a = apptById(id);
    if (!a) return;
    if (isPastDue(a)) { markDone(a.id); return; }
    openSheet(`<h2 class="sheet-title" id="sheet-title">${esc((clientById(a.clientId) || { name: 'Booking' }).name)}</h2>${apptCard(a)}
      <button class="btn ghost wide" type="button" data-act="open-client" data-id="${a.clientId}">See client</button>
      <button class="btn ghost wide" type="button" data-act="close">Close</button>`);
  }

  /* ----- Mark done: the automation hub ----- */
  function markDone(id) {
    const a = apptById(id);
    if (!a) return;
    const c = clientById(a.clientId) || { name: 'Client' };
    const s = serviceById(a.serviceId) || { price: 0, mins: 90 };
    let finish = a.time ? toMins(a.time) + s.mins : 0;
    if (a.date === todayKey() && nowMins() > toMins(a.time)) finish = Math.min(nowMins(), toMins(a.time) + 600);
    finish = Math.round(finish / 5) * 5;
    const askFull = state.phase === 1 && c.id && !c.fullPrice;
    openSheet(`<form id="done-form" novalidate>
      <h2 class="sheet-title" id="sheet-title">Finish ${esc(firstName(c.name))}'s set</h2>
      <p class="muted" style="margin-top:-8px">${esc(fmtDayLong(a.date))}</p>
      <div class="field-row">
        <label class="field"><span>Started</span><input name="start" type="time" value="${esc(a.time)}" step="60" required></label>
        <label class="field"><span>Finished</span><input name="finish" type="time" value="${esc(fromMins(finish))}" step="60" required></label>
      </div>
      <p class="hint" id="done-mins"></p>
      <label class="field"><span>Amount paid ($)</span><input name="paid" type="number" inputmode="decimal" min="0" step="0.5" value="${esc(s.price)}" required></label>
      ${askFull ? `<fieldset class="field"><legend>Did you ask: would she keep coming at full price?</legend>
        <div class="chips" id="fp-chips">${FULL_PRICE.slice(1).map(([v, l]) => `<button type="button" class="chip" data-fp="${v}" aria-pressed="false">${l}</button>`).join('')}</div>
      </fieldset>` : ''}
      <p class="hint warn" id="done-err"></p>
      <div class="sheet-actions">
        <button class="btn ghost" type="button" data-act="close">Not yet</button>
        <button class="btn primary" type="submit">✓ Mark done</button>
      </div>
      <button class="btn danger wide" type="button" data-act="delete-appt" data-id="${a.id}">She didn't come</button>
    </form>`);
    const f = $('#done-form').elements;
    const minsOf = () => { let m = toMins(f.finish.value) - toMins(f.start.value); if (m < 0) m += 1440; return m; };
    const showMins = () => { $('#done-mins').textContent = f.start.value && f.finish.value ? `Set time: ${fmtDur(minsOf())}` : ''; };
    f.start.addEventListener('input', showMins);
    f.finish.addEventListener('input', showMins);
    showMins();
    let fp = '';
    const chips = $('#fp-chips');
    if (chips) chips.addEventListener('click', (e) => {
      const b = e.target.closest('[data-fp]');
      if (!b) return;
      fp = fp === b.dataset.fp ? '' : b.dataset.fp;
      $$('#fp-chips .chip').forEach((x) => { const on = x.dataset.fp === fp; x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', on); });
    });
    $('#done-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const mins = minsOf();
      const paid = Number(f.paid.value);
      if (!f.start.value || !f.finish.value || !mins) { $('#done-err').textContent = 'Please check the start and finish times.'; return; }
      if (!(paid >= 0) || f.paid.value === '') { $('#done-err').textContent = 'Please enter the amount paid (0 is fine).'; return; }
      // 1. the appointment
      a.status = 'done';
      a.time = f.start.value;
      a.done = { start: f.start.value, finish: f.finish.value, mins, paid, at: Date.now() };
      // 2. Money: log the income
      state.income = state.income.filter((i) => i.apptId !== a.id);
      state.income.push({ id: uid(), date: a.date, amount: paid, apptId: a.id, clientId: a.clientId });
      // 3. Speed: record the set time
      state.speed = state.speed.filter((x) => x.apptId !== a.id);
      state.speed.push({ id: uid(), date: a.date, serviceId: a.serviceId, kind: (serviceById(a.serviceId) || {}).kind || 'other', mins, apptId: a.id });
      // 4. the client's last visit and next-due date come from her done appointments
      if (fp && clientById(a.clientId)) clientById(a.clientId).fullPrice = fp;
      save();
      afterDone(a);
    });
  }

  function afterDone(a) {
    const c = clientById(a.clientId) || { name: 'Client' };
    const s = serviceById(a.serviceId) || {};
    const mins = a.done.mins;
    let speedLine = '';
    if (s.kind === 'simple') speedLine = mins < 90 ? 'Under your 90-minute goal 🎉' : `${fmtDur(mins - 89)} over your 90-minute goal`;
    const info = clientInfo(c);
    const rebooked = info.next && info.next.date > a.date;
    const nextDate = addDays(a.date, INFILL_DAYS);
    const hasPhoto = state.photos.some((p) => p.apptId === a.id);
    openSheet(`<div class="result">
        <div class="big-emoji" aria-hidden="true">💅</div>
        <b id="sheet-title">Set done</b>
        <p>${esc(fmtDur(mins))}${speedLine ? `<br>${esc(speedLine)}` : ''}</p>
        <p>${esc(money(a.done.paid))} logged</p>
        <p class="small muted">Put aside ${esc(money(a.done.paid * TAX_RATE))} for tax and ACC</p>
      </div>
      ${rebooked
        ? `<p class="hint" style="margin:8px 0 0;text-align:center">Next visit booked for ${esc(fmtDayLong(info.next.date))} ✓</p>`
        : `<button class="btn primary wide" type="button" data-act="rebook" data-id="${a.id}">📅 Book her next infill</button>
           <p class="hint" style="margin:8px 4px 0;text-align:center">Suggested: ${esc(fmtDayLong(nextDate))}, 3 weeks after this set</p>`}
      <button class="btn ${hasPhoto ? 'ghost' : 'primary'} wide" type="button" data-act="photo" data-id="${a.id}">📸 ${hasPhoto ? 'Add another photo' : 'Add a photo of the set'}</button>
      <button class="btn ghost wide" type="button" data-act="close">Finish</button>`);
  }

  /* ----- Photos ----- */
  let photoTarget = null;
  function pickPhoto(target) {
    photoTarget = target;
    $('#photo-input').value = '';
    $('#photo-input').click();
  }
  $('#photo-input').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    const target = photoTarget;
    photoTarget = null;
    if (!file || !target) return;
    try {
      const data = await shrinkImage(file);
      const id = uid();
      await photoDb.put(id, data);
      state.photos.push({ id, clientId: target.clientId, apptId: target.apptId || '', date: target.date || todayKey(), posted: false });
      save();
      showToast('Photo saved. It\'s ready for your content queue 📸');
      if (target.then) target.then();
    } catch (err) {
      showToast('That photo couldn\'t be saved');
    }
  });

  function viewPhoto(id) {
    const p = state.photos.find((x) => x.id === id);
    if (!p) return;
    const c = clientById(p.clientId) || { name: '' };
    openSheet(`<h2 class="sheet-title" id="sheet-title">${esc(c.name)}</h2>
      <p class="muted" style="margin-top:-8px">${esc(fmtDayLong(p.date))}</p>
      <img class="photo-full" alt="Set from ${esc(fmtDay(p.date))}" data-photo="${p.id}">
      <label class="toggle-row" style="margin-top:14px"><span>Posted</span><input type="checkbox" id="photo-posted"${p.posted ? ' checked' : ''}></label>
      <div class="sheet-actions">
        <button class="btn danger" type="button" data-act="delete-photo" data-id="${p.id}">Delete</button>
        <button class="btn ghost" type="button" data-act="open-client" data-id="${p.clientId}">Back</button>
      </div>`);
    loadPhotos();
    $('#photo-posted').addEventListener('change', (e) => { p.posted = e.target.checked; save(); });
  }

  /* ----- Messages (text or Instagram, nothing to set up) ----- */
  function messageText(kind, c, a) {
    const name = firstName(c.name);
    if ((kind === 'reminder' || kind === 'confirm') && a) {
      const when = `${fmtDayLong(a.date)} at ${fmtTime(a.time)}`;
      return kind === 'confirm'
        ? `Hi ${name}, you're booked in for your nails on ${when} 💅 Looking forward to seeing you!`
        : `Hi ${name}, just a reminder of your nail appointment on ${when} 💅 See you then!`;
    }
    const info = clientInfo(c);
    return info.nextDue
      ? `Hi ${name}, your infill is due around ${fmtDayLong(info.nextDue)}. Would you like me to book you in? 💅`
      : `Hi ${name}, would you like to book your next nail appointment? 💅`;
  }

  function openMessage(clientId, kind, apptId) {
    const c = clientById(clientId);
    if (!c) return;
    const a = apptId ? apptById(apptId) : null;
    if (!c.phone && !c.insta) {
      showToast(`Add ${firstName(c.name)}'s phone or Instagram first`);
      clientForm(c, () => openMessage(clientId, kind, apptId));
      return;
    }
    openSheet(`<h2 class="sheet-title" id="sheet-title">Message ${esc(firstName(c.name))}</h2>
      <label class="field"><span>Message</span><textarea id="msg-text" rows="4">${esc(messageText(kind, c, a))}</textarea></label>
      ${c.phone ? '<button class="btn primary wide" type="button" data-act="send-sms">💬 Send as a text</button>' : ''}
      ${c.insta ? '<button class="btn ghost wide" type="button" data-act="send-insta">📷 Copy and open Instagram</button>' : ''}
      <button class="btn ghost wide" type="button" data-act="close">Cancel</button>`);
    sheet.dataset.msgClient = clientId;
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
  }

  /* ----- Phase change ----- */
  function nextPhaseSheet() {
    const next = PHASES[state.phase];
    if (!next) return;
    const met = phaseGoals().every((g) => g.met);
    openSheet(`<h2 class="sheet-title" id="sheet-title">Move to Phase ${next.n}: ${esc(next.name)}?</h2>
      ${met ? '<p>You\'ve hit every goal. Well done 🎉</p>' : '<p>Not every goal is ticked yet. You can still move on if you feel ready.</p>'}
      <p class="section-title">What changes</p>
      <div class="note-box">
        <b>Weekly money target</b><p>${money(next.weekly)}</p>
        <b>Weekly appointment cap</b><p>${next.cap}</p>
      </div>
      <p class="section-title">Focus</p>
      ${next.focus.map((f) => `<p class="small">${esc(f)}</p>`).join('')}
      ${next.n === 2 ? '<p class="hint" style="margin-top:12px">Next, update your prices in ⚙️ Settings. Builder gel is $65–75 in Phase 2.</p>' : ''}
      <div class="sheet-actions">
        <button class="btn ghost" type="button" data-act="close">Not yet</button>
        <button class="btn primary" type="button" data-act="confirm-phase">Move on</button>
      </div>`);
  }

  /* ----- Settings ----- */
  function openSettings(focus) {
    const ph = PHASES[state.phase - 1];
    openSheet(`<h2 class="sheet-title" id="sheet-title">Settings</h2>
      <p class="section-title" style="margin-top:0">Look</p>
      <p class="small muted">The same looks as My Planner, so the two apps match.</p>
      <div class="look-grid" id="look-pick">${Object.entries(LOOKS).map(([k, L]) => `<button class="look-card${k === state.look ? ' is-active' : ''}" type="button" data-look="${k}" aria-pressed="${k === state.look}">${L.label}</button>`).join('')}</div>

      <p class="section-title">Services and prices</p>
      <form id="svc-form" novalidate>
        ${state.services.map((s) => `<div class="service-row" data-svc="${s.id}">
          <label class="field"><span>Service</span><input name="name" type="text" value="${esc(s.name)}"></label>
          <label class="field"><span>Price $</span><input name="price" type="number" inputmode="decimal" min="0" step="1" value="${esc(s.price)}"></label>
          <label class="field"><span>Minutes</span><input name="mins" type="number" inputmode="numeric" min="5" step="5" value="${esc(s.mins)}"></label>
        </div>`).join('')}
        <button class="link-btn" type="button" data-act="add-service">+ Add a service</button>
        <label class="field" style="margin-top:12px"><span>Weekly appointment cap (to avoid burnout)</span><input name="cap" type="number" inputmode="numeric" min="1" step="1" value="${state.weekCap}"></label>
        <button class="btn primary wide" type="submit">Save services and cap</button>
      </form>

      <p class="section-title">Phase</p>
      <p>Phase ${ph.n}: ${esc(ph.name)}</p>
      <p class="small muted">${esc(ph.when)}</p>
      ${state.phase > 1 ? '<button class="btn ghost wide" type="button" data-act="prev-phase">Go back a phase</button>' : ''}

      <p class="section-title" id="backup-section">Backup</p>
      <p class="small">Your clients and photos are saved only on this phone. A backup is a file locked with a password. Save it to Files, iCloud Drive or email.</p>
      <p class="small muted">${state.backup.last ? `Last backup: ${esc(fmtDayLong(keyOf(new Date(state.backup.last))))}` : 'No backup yet.'}</p>
      <label class="field"><span>Backup password</span><input id="backup-pass" type="password" autocomplete="new-password" placeholder="At least 6 characters"></label>
      <p class="hint">Keep this password safe. Without it the backup can't be opened.</p>
      <button class="btn primary wide" type="button" data-act="backup-make" id="backup-make">Make a backup</button>
      <button class="btn primary wide" type="button" data-act="backup-share" id="backup-share" hidden>📤 Save the backup file</button>
      <button class="btn ghost wide" type="button" data-act="backup-restore">Restore from a backup</button>

      <button class="btn ghost wide" type="button" data-act="close" style="margin-top:24px">Close</button>`);
    if (focus === 'backup') setTimeout(() => { $('#backup-section').scrollIntoView({ block: 'start' }); $('#backup-pass').focus(); }, 80);

    $('#look-pick').addEventListener('click', (e) => {
      const b = e.target.closest('[data-look]');
      if (!b) return;
      state.look = b.dataset.look;
      save();
      applyLook();
      $$('#look-pick [data-look]').forEach((x) => { const on = x === b; x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', on); });
    });
    $('#svc-form').addEventListener('submit', (e) => {
      e.preventDefault();
      $$('#svc-form .service-row').forEach((row) => {
        const s = serviceById(row.dataset.svc);
        if (!s) return;
        const name = $('[name="name"]', row).value.trim();
        const price = Number($('[name="price"]', row).value);
        const mins = Math.round(Number($('[name="mins"]', row).value));
        if (name) s.name = name;
        if (price >= 0) s.price = price;
        if (mins >= 5) s.mins = mins;
      });
      const cap = Math.round(Number(e.target.elements.cap.value));
      if (cap >= 1) state.weekCap = cap;
      save();
      showToast('Saved');
    });
  }

  /* ----- Backup and restore (AES-GCM, same method as My Planner) ----- */
  const toB64 = (buf) => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  const fromB64 = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
  async function backupKey(pass, salt, iterations) {
    const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function encryptBackup(obj, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const iter = 310000;
    const key = await backupKey(pass, salt, iter);
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj)));
    return JSON.stringify({ app: 'nail-hub-backup', v: 1, kdf: 'PBKDF2-SHA256', iter, salt: toB64(salt), iv: toB64(iv), data: toB64(data), created: new Date().toISOString() });
  }
  async function decryptBackup(text, pass) {
    const f = JSON.parse(text);
    if (!f || f.app !== 'nail-hub-backup') throw new Error('not a backup');
    const iter = Math.min(Math.max(Number(f.iter) || 310000, 100000), 2000000);
    const key = await backupKey(pass, fromB64(f.salt), iter);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(f.iv) }, key, fromB64(f.data));
    return JSON.parse(td.decode(plain));
  }
  async function deliverFile(name, text) {
    const file = new File([text], name, { type: 'application/octet-stream' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Nail Hub backup' }); return true; } catch (e) {
        if (e && e.name === 'AbortError') return false;
      }
    }
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return true;
  }
  let pendingBackup = null;
  async function makeBackup() {
    const pass = $('#backup-pass').value;
    if (pass.length < 6) { showToast('Choose a password with at least 6 characters'); $('#backup-pass').focus(); return; }
    $('#backup-make').disabled = true;
    try {
      const photos = {};
      for (const p of state.photos) { try { photos[p.id] = await photoDb.get(p.id); } catch (e) { /* skip */ } }
      pendingBackup = { name: `nail-hub-backup-${todayKey()}.nailhub`, text: await encryptBackup({ state, photos }, pass) };
      $('#backup-make').hidden = true;
      $('#backup-share').hidden = false;
      showToast('Backup ready. Tap "Save the backup file" 📤');
    } catch (e) {
      showToast('Something went wrong making the backup');
    } finally {
      $('#backup-make').disabled = false;
    }
  }
  async function shareBackup() {
    if (!pendingBackup) return;
    const ok = await deliverFile(pendingBackup.name, pendingBackup.text);
    if (ok) {
      state.backup.last = Date.now();
      pendingBackup = null;
      save();
      showToast('Backup saved 💾');
      $('#backup-share').hidden = true;
      $('#backup-make').hidden = false;
    }
  }
  $('#backup-file').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    const passEl = $('#backup-pass');
    if (!file || !passEl) return;
    let data;
    try { data = await decryptBackup(await file.text(), passEl.value); } catch (err) {
      showToast('That password or file didn\'t work');
      return;
    }
    const incoming = normState(data.state);
    if (!confirm(`Replace everything on this phone with this backup? It has ${incoming.clients.length} client${incoming.clients.length === 1 ? '' : 's'}.`)) return;
    try {
      await photoDb.clear();
      for (const [id, src] of Object.entries(data.photos || {})) if (src) await photoDb.put(id, src);
    } catch (err) { /* photos are a bonus; the client list matters most */ }
    state = incoming;
    save();
    applyLook();
    closeSheet();
    showToast('Backup restored');
  });

  /* ================= Look ================= */
  function applyLook() {
    const L = LOOKS[state.look] || LOOKS.clean;
    const root = document.documentElement;
    root.setAttribute('data-look', state.look);
    if (L.font && !document.getElementById(`font-${state.look}`)) {
      const l = document.createElement('link');
      l.id = `font-${state.look}`;
      l.rel = 'stylesheet';
      l.href = `https://fonts.googleapis.com/css2?family=${L.font}&display=swap`;
      document.head.appendChild(l);
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', L.bg);
  }

  /* ================= Actions ================= */
  const actions = {
    'close': () => closeSheet(),
    'settings': (el) => openSettings(el.dataset.focus),
    'new-booking': () => bookingForm(),
    'new-client': () => clientForm(null),
    'open-client': (el) => openClient(el.dataset.id),
    'edit-client': (el) => clientForm(clientById(el.dataset.id)),
    'book-client': (el) => bookingForm({ clientId: el.dataset.id }),
    'open-appt': (el) => openAppt(el.dataset.id),
    'edit-appt': (el) => bookingForm({ appt: apptById(el.dataset.id) }),
    'mark-done': (el) => markDone(el.dataset.id),
    'toggle-past': () => { showPast = !showPast; render(); },
    'toggle-course': () => { state.courseDone = !state.courseDone; save(); render(); if (state.courseDone) showToast('Course complete. Amazing 🎓'); },
    'next-phase': () => nextPhaseSheet(),
    'confirm-phase': () => {
      const next = PHASES[state.phase];
      if (!next) return;
      state.phaseHistory.push({ from: state.phase, to: next.n, date: todayKey() });
      state.phase = next.n;
      state.weekCap = Math.max(state.weekCap, next.cap);
      save();
      closeSheet();
      showToast(`Welcome to Phase ${next.n} ✨`);
      if (next.n === 2) setTimeout(() => openSettings(), 400);
    },
    'prev-phase': () => {
      if (state.phase <= 1 || !confirm('Go back to the previous phase?')) return;
      state.phase -= 1;
      save();
      openSettings();
    },
    'delete-client': (el) => {
      const c = clientById(el.dataset.id);
      if (!c || !confirm(`Delete ${c.name}? Her bookings and photos go too. Money and set times already logged stay.`)) return;
      state.appts = state.appts.filter((a) => a.clientId !== c.id);
      state.photos.filter((p) => p.clientId === c.id).forEach((p) => photoDb.del(p.id).catch(() => {}));
      state.photos = state.photos.filter((p) => p.clientId !== c.id);
      state.clients = state.clients.filter((x) => x.id !== c.id);
      save();
      closeSheet();
      showToast('Client deleted');
    },
    'delete-appt': (el) => {
      const a = apptById(el.dataset.id);
      if (!a) return;
      const msg = a.gcal ? 'Cancel this booking? Remember to delete it from Google Calendar too.' : 'Cancel this booking?';
      if (!confirm(msg)) return;
      state.appts = state.appts.filter((x) => x.id !== a.id);
      save();
      closeSheet();
      showToast('Booking cancelled');
    },
    'gcal': (el) => {
      const a = apptById(el.dataset.id);
      if (a) { a.gcal = true; save(); }
      return true; // let the link open
    },
    'rebook': (el) => {
      const a = apptById(el.dataset.id);
      if (a) bookingForm({ clientId: a.clientId, date: addDays(a.date, INFILL_DAYS), time: a.time, fromAppt: a.id });
    },
    'photo': (el) => {
      const a = apptById(el.dataset.id);
      if (a) pickPhoto({ clientId: a.clientId, apptId: a.id, date: a.date, then: () => { if (sheet.open && $('#sheet-content [data-act="rebook"], #sheet-content [data-act="photo"]')) afterDone(a); } });
    },
    'photo-client': (el) => pickPhoto({ clientId: el.dataset.id, then: () => openClient(el.dataset.id) }),
    'view-photo': (el) => viewPhoto(el.dataset.id),
    'delete-photo': (el) => {
      const p = state.photos.find((x) => x.id === el.dataset.id);
      if (!p || !confirm('Delete this photo?')) return;
      state.photos = state.photos.filter((x) => x.id !== p.id);
      photoDb.del(p.id).catch(() => {});
      save();
      openClient(p.clientId);
    },
    'message': (el) => openMessage(el.dataset.id, el.dataset.kind, el.dataset.appt),
    'send-sms': () => {
      const c = clientById(sheet.dataset.msgClient);
      if (!c) return;
      const num = c.phone.replace(/[^\d+]/g, '');
      // iPhone uses "&body=", other phones use "?body="
      const sep = /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? '&' : '?';
      location.href = `sms:${num}${sep}body=${encodeURIComponent($('#msg-text').value)}`;
    },
    'send-insta': async () => {
      const c = clientById(sheet.dataset.msgClient);
      if (!c) return;
      const ok = await copyText($('#msg-text').value);
      showToast(ok ? 'Message copied. Paste it into the chat.' : 'Copy the message first, then paste it.');
      setTimeout(() => window.open(`https://ig.me/m/${encodeURIComponent(c.insta)}`, '_blank', 'noopener'), ok ? 600 : 0);
    },
    'add-service': () => {
      state.services.push({ id: uid(), name: 'New service', kind: 'other', price: 50, mins: 90 });
      save();
      openSettings();
      const inputs = $$('#svc-form .service-row [name="name"]');
      if (inputs.length) { inputs[inputs.length - 1].focus(); inputs[inputs.length - 1].select(); }
    },
    'backup-make': () => makeBackup(),
    'backup-share': () => shareBackup(),
    'backup-restore': () => {
      if (!$('#backup-pass').value) { showToast('First type the backup\'s password above'); $('#backup-pass').focus(); return; }
      $('#backup-file').click();
    },
  };

  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { setView(go.dataset.go); return; }
    const tab = e.target.closest('.tab[data-view]');
    if (tab) { setView(tab.dataset.view); return; }
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const fn = actions[el.dataset.act];
    if (!fn) return;
    const keepDefault = fn(el) === true;
    if (!keepDefault && el.tagName === 'A') e.preventDefault();
  });
  $('#client-search').addEventListener('input', renderClients);

  // Keep "to finish" and "coming up" fresh when the app comes back to the front
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !sheet.open) render(); });
  setInterval(() => { if (!document.hidden && !sheet.open) render(); }, 60000);

  applyLook();
  render();

  // For tests: expose read-only helpers
  window.__nailHub = { get state() { return state; } };
})();
