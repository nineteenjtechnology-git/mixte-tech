// Site public : menu mobile, coordonnées, dates du calendrier et annonces publiques. Fonctionne sans JavaScript (contenu statique).
const cfg = window.MIXTE_CONFIG || {};
const $ = (s, r = document) => r.querySelector(s); const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const tz = 'Africa/Abidjan';
const day = (d) => new Intl.DateTimeFormat('fr-FR', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d));
const hour = (d) => new Intl.DateTimeFormat('fr-FR', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(d)).replace(':', ' h ').replace(/ h 00$/, ' h');
const isDate = (v) => v && !Number.isNaN(Date.parse(v));
const show = (v) => (isDate(v) ? day(v) : v || '');

// Menu mobile
const toggle = $('.nav-toggle'); const nav = $('#site-nav');
if (toggle && nav) {
  const set = (open) => { nav.classList.toggle('is-open', open); toggle.setAttribute('aria-expanded', String(open)); };
  toggle.addEventListener('click', () => set(!nav.classList.contains('is-open')));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.site-header')) set(false); });
}
// Provenance (QR code ou prospectus) : ?src=flyer garde l'origine jusqu'à l'inscription.
const qs = new URLSearchParams(location.search); if (qs.get('src')) sessionStorage.setItem('mt-src', qs.get('src').slice(0, 20)); if (qs.get('ref')) sessionStorage.setItem('mt-ref', qs.get('ref').slice(0, 24));

// Coordonnées de l'organisation
const o = cfg.organizer || {};
$$('[data-fill]').forEach((el) => { const v = o[el.dataset.fill]; if (v) { el.textContent = v; if (el.tagName === 'A') el.href = (el.dataset.fill === 'email' ? 'mailto:' : el.dataset.fill === 'whatsapp' ? 'https://wa.me/' : 'tel:') + String(v).replace(/[^\w@.+-]/g, '') ; } });
$$('[data-if]').forEach((el) => { el.hidden = !o[el.dataset.if]; });

// Calendrier : depuis la base (production) ou depuis config.js (démonstration)
async function calendar() {
  if (cfg.mode !== 'supabase') {
    const d = cfg.dates || {}; return { reg_open: d.registrationOpens, reg_close: d.registrationCloses, test: d.test, test_end: d.testEnds, makeup: d.makeup, results: d.results, training: d.training };
  }
  const cached = sessionStorage.getItem('mt-cal'); if (cached) { const c = JSON.parse(cached); if (Date.now() - c.t < 600e3) return c.v; }
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/public_calendar`, { method: 'POST', signal: ctl.signal, headers: { apikey: cfg.supabaseAnonKey, 'Content-Type': 'application/json' }, body: '{}' });
    const j = await r.json(); const v = { reg_open: j?.registration_opens_at, reg_close: j?.registration_closes_at, test: j?.test?.starts_at, test_end: j?.test?.ends_at, makeup: j?.test?.makeup_starts_at, duration: j?.test?.duration_minutes };
    sessionStorage.setItem('mt-cal', JSON.stringify({ t: Date.now(), v })); return v;
  } catch { return {}; } finally { clearTimeout(to); }
}
calendar().then((c) => {
  const text = { reg_open: show(c.reg_open), reg_close: show(c.reg_close), test: isDate(c.test) ? `${day(c.test)}${isDate(c.test_end) ? `, de ${hour(c.test)} à ${hour(c.test_end)}` : ''}` : show(c.test), makeup: show(c.makeup), results: show(c.results), training: show(c.training), test_day: show(c.test) };
  $$('[data-slot]').forEach((el) => { const v = text[el.dataset.slot]; if (v) el.textContent = v; });
}).catch(() => {});

// Annonces publiques
async function announcements() {
  const box = $('#annonces'); if (!box) return;
  let rows = cfg.announcements || [];
  if (cfg.mode === 'supabase') {
    try { const r = await fetch(`${cfg.supabaseUrl}/rest/v1/announcements?select=title,body,published_at&audience=eq.public&published_at=lte.${new Date().toISOString()}&order=published_at.desc&limit=3`, { headers: { apikey: cfg.supabaseAnonKey } }); rows = await r.json(); } catch { rows = []; }
  }
  if (!Array.isArray(rows) || !rows.length) return;
  const list = $('#annonces-list'); list.replaceChildren(...rows.map((a) => { const li = document.createElement('li'); li.className = 'card card--tint'; const h = document.createElement('h3'); h.textContent = a.title; const p = document.createElement('p'); p.className = 'muted'; p.textContent = a.body; li.append(h, p); return li; }));
  box.hidden = false;
}
// Calendrier des panels et prospectus (liste dans config.js ; seuls les liens http(s) ou relatifs sont acceptés)
const safe = (u) => (/^(https?:\/\/|\/)/.test(String(u || '')) ? u : null);
const panels = (cfg.panels || []).filter((p) => p && p.title);
if (panels.length && $('#panels')) {
  $('#panels-list').replaceChildren(...panels.map((p) => { const li = document.createElement('li'); const w = document.createElement('span'); w.className = 'when'; w.textContent = show(p.date); const b = document.createElement('span');
    const link = safe(p.link); if (link) { const a = document.createElement('a'); a.href = link; a.rel = 'noopener'; a.textContent = p.title; b.append(a); } else b.textContent = p.title; li.append(w, b); return li; }));
  $('#panels').hidden = false;
}
const flyers = (cfg.flyers || []).filter((f) => f && safe(f.url));
if (flyers.length && $('#prospectus')) {
  $('#prospectus-list').replaceChildren(...flyers.map((f) => { const li = document.createElement('li'); const a = document.createElement('a'); a.className = 'btn btn--sm btn--ghost'; a.href = f.url; a.rel = 'noopener'; a.textContent = f.title || 'Prospectus'; li.append(a); return li; }));
  $('#prospectus').hidden = false;
}
announcements();
