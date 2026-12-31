// Règles métier pures, identiques à celles des fonctions SQL (supabase/migrations/0003_functions.sql).
// Utilisées par le mode démonstration et vérifiées par tests/rules.test.mjs.
export const TEAM_SIZE = 4;
export const PER_GENDER = 2;
export const normalizeCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const formatCode = (raw) => `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
export const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
export function newCode(rnd = Math.random) { let c = ''; for (let i = 0; i < 8; i++) c += ALPHABET[Math.floor(rnd() * ALPHABET.length)]; return formatCode(c); }
export const countBy = (members) => ({ F: members.filter((m) => m.gender === 'F').length, M: members.filter((m) => m.gender === 'M').length });
export const freeSlots = (members) => { const c = countBy(members); return { F: Math.max(PER_GENDER - c.F, 0), M: Math.max(PER_GENDER - c.M, 0) }; };
export function canJoin(members, gender) {
  if (members.length >= TEAM_SIZE) return { ok: false, error: 'team_full' };
  if (freeSlots(members)[gender] <= 0) return { ok: false, error: 'no_slot_for_gender', gender };
  return { ok: true };
}
// Cycle de vie calculé : Brouillon (incomplète), Complète (au complet), Soumise (au complet et verrouillée).
export const teamState = (count, locked, size = TEAM_SIZE) => (count < size ? 'draft' : locked ? 'submitted' : 'complete');
// Origine par code QR : un code par université, un code par délégué.
export const univRef = (i) => 'u-' + String(i.short_name || i.name).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '');
export const isFinished = (a) => a.status === 'submitted' || a.status === 'auto_submitted';
// Note finale d'une personne : moyenne de ses tentatives terminées (D-25). Aucune tentative terminée : absent (null).
export function averageAttempts(attempts) {
  const done = attempts.filter(isFinished); if (!done.length) return null;
  const avg = (k) => done.reduce((s, a) => s + a[k], 0) / done.length;
  return { score: avg('score'), duration: avg('duration') };
}
// Moyenne sur la taille d'équipe (un absent compte 0), départage par la somme des durées (durée maximale pour un absent).
export function rankTeams(teams, maxDurationSeconds, teamSize = TEAM_SIZE) {
  const rows = teams.map((t) => {
    let score = 0; let duration = 0;
    for (const attempts of t.members) { const b = averageAttempts(attempts); score += b ? b.score : 0; duration += b ? b.duration : maxDurationSeconds; }
    return { id: t.id, score: Math.round((score / teamSize) * 100) / 100, duration: Math.round(duration) };
  }).sort((a, b) => b.score - a.score || a.duration - b.duration);
  let rank = 0;
  rows.forEach((r, i) => { if (i === 0 || r.score !== rows[i - 1].score || r.duration !== rows[i - 1].duration) rank = i + 1; r.rank = rank; });
  return rows;
}
// Tirage par niveau, réparti entre les catégories.
export function drawQuestions(bank, comp, rnd = Math.random) {
  const shuffle = (a) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  const out = [];
  for (const [level, n] of [[1, comp.easy], [2, comp.medium], [3, comp.hard]]) {
    if (!n) continue;
    const pool = bank.filter((q) => q.status === 'approved' && q.level === level);
    if (pool.length < n) throw new Error('mt:bank_too_small');
    const cats = Object.values(pool.reduce((m, q) => ((m[q.category] ||= []).push(q), m), {})).map(shuffle);
    const picked = [];
    for (let i = 0; picked.length < n; i++) for (const c of cats) if (c[i] && picked.length < n) picked.push(c[i]);
    out.push(...picked);
  }
  return out;
}
export const isPhone = (s) => /^\+?[0-9]{8,15}$/.test(String(s || '').replace(/[\s.\-()]/g, ''));
export const cleanPhone = (s) => String(s || '').replace(/[\s.\-()]/g, '');
export const passwordError = (pw) => (String(pw || '').length < 10 ? '10 caractères minimum.' : null);
