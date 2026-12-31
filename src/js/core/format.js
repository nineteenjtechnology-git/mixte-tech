// Dates : l'heure d'Abidjan est UTC+0 toute l'année, sans changement d'heure.
const f = (o) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Abidjan', ...o });
const D = (d) => (d instanceof Date ? d : new Date(d));
export const fmtDate = (d) => f({ day: 'numeric', month: 'long', year: 'numeric' }).format(D(d));
export const fmtShort = (d) => f({ day: '2-digit', month: '2-digit', year: 'numeric' }).format(D(d));
export const fmtDay = (d) => f({ weekday: 'long', day: 'numeric', month: 'long' }).format(D(d));
export const fmtTime = (d) => f({ hour: 'numeric', minute: '2-digit' }).format(D(d)).replace(/\u202f|\s/g, ' ').replace(':', '\u00a0h\u00a0').replace(/\u00a0h\u00a000$/, '\u00a0h');
export const fmtDateTime = (d) => `${fmtDate(d)}, ${fmtTime(d)}`;
export const clock = (s) => { s = Math.max(0, Math.floor(s)); const p = (n) => String(n).padStart(2, '0'); return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`; };
export const fmtDuration = (min) => (min % 60 === 0 ? `${min / 60} h` : min > 60 ? `${Math.floor(min / 60)} h ${min % 60}` : `${min} min`);
export const toInput = (d) => (d ? D(d).toISOString().slice(0, 16) : '');
export const fromInput = (v) => (v ? `${v}:00Z` : '');
export const plural = (n, one, many) => `${n} ${n > 1 ? many || one + 's' : one}`;
export const fullName = (p) => [p?.last_name, p?.first_names].filter(Boolean).join(' ');
