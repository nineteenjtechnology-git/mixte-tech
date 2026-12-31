// Règles métier pures (mode démonstration) : les mêmes que celles des fonctions SQL, vérifiées sur les scénarios du Plan de tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canJoin, freeSlots, teamState, rankTeams, averageAttempts, drawQuestions, newCode, normalizeCode, ALPHABET, univRef, passwordError, isPhone } from '../src/js/api/rules.js';

const m = (...g) => g.map((gender) => ({ gender }));
const att = (score, duration, status = 'submitted') => ({ score, duration, status });

test('mixité 2 filles + 2 garçons : une 3e fille et un 5e membre sont refusés', () => {
  assert.deepEqual(canJoin(m('F', 'F', 'M'), 'F'), { ok: false, error: 'no_slot_for_gender', gender: 'F' });
  assert.deepEqual(canJoin(m('F', 'M', 'M'), 'F'), { ok: true });
  assert.deepEqual(canJoin(m('F', 'F', 'M', 'M'), 'M'), { ok: false, error: 'team_full' });
  assert.deepEqual(freeSlots(m('F', 'M', 'M')), { F: 1, M: 0 });
});
test('cycle de vie : Brouillon, Complète, Soumise (verrouillée)', () => {
  assert.equal(teamState(3, false), 'draft'); assert.equal(teamState(4, false), 'complete'); assert.equal(teamState(4, true), 'submitted'); assert.equal(teamState(3, true), 'draft');
});
test('note d’équipe : moyenne sur quatre, absent à 0 et durée maximale, départage par la somme des durées', () => {
  const rows = rankTeams([
    { id: 'A', members: [[att(10, 600)], [att(10, 700)], [att(4, 800)], []] },
    { id: 'B', members: [[att(10, 500)], [att(10, 500)], [att(4, 600)], []] },
    { id: 'C', members: [[att(1, 100)], [], [], []] }], 3600);
  assert.deepEqual(rows.map((r) => [r.id, r.score, r.duration, r.rank]), [['B', 6, 5200, 1], ['A', 6, 5700, 2], ['C', 0.25, 10900, 3]]);
});
test('égalité parfaite : même rang', () => {
  const rows = rankTeams([{ id: 'A', members: [[att(8, 100)], [], [], []] }, { id: 'B', members: [[att(8, 100)], [], [], []] }], 60);
  assert.deepEqual(rows.map((r) => r.rank), [1, 1]);
});
test('note finale : moyenne des tentatives terminées (D-25), les tentatives annulées ou en cours ne comptent pas', () => {
  assert.deepEqual(averageAttempts([att(10, 600), att(6, 800), att(99, 1, 'cancelled'), att(99, 1, 'in_progress')]), { score: 8, duration: 700 });
  assert.equal(averageAttempts([att(5, 1, 'in_progress')]), null);
});
test('tirage par niveau, réparti entre les catégories, sans doublon', () => {
  const bank = []; for (const lvl of [1, 2, 3]) for (const cat of ['logic', 'digital', 'general']) for (let i = 0; i < 4; i++) bank.push({ id: `${lvl}${cat}${i}`, level: lvl, category: cat, status: 'approved' });
  const d = drawQuestions(bank, { easy: 3, medium: 2, hard: 1 });
  assert.equal(d.length, 6); assert.equal(new Set(d.map((q) => q.id)).size, 6);
  assert.deepEqual([1, 2, 3].map((l) => d.filter((q) => q.level === l).length), [3, 2, 1]);
  assert.equal(new Set(d.filter((q) => q.level === 1).map((q) => q.category)).size, 3, 'une question par catégorie pour 3 faciles');
  assert.throws(() => drawQuestions(bank.slice(0, 5), { easy: 9, medium: 0, hard: 0 }), /bank_too_small/);
});
test('code d’équipe : alphabet sans caractères ambigus, format XXXX-XXXX, saisie tolérante', () => {
  for (let i = 0; i < 200; i++) assert.match(newCode(), /^[A-HJKMNP-TV-Z2-9]{4}-[A-HJKMNP-TV-Z2-9]{4}$/);
  assert.equal(ALPHABET.length, 30); assert.equal(normalizeCode(' k7m2-9qxa '), 'K7M29QXA');
});
test('code QR par université, mot de passe et téléphone', () => {
  assert.equal(univRef({ name: 'Université de test', short_name: 'UVCI' }), 'u-uvci'); assert.equal(univRef({ name: 'École d’Été' }), 'u-ecoledete');
  assert.equal(passwordError('123456789'), '10 caractères minimum.'); assert.equal(passwordError('1234567890'), null);
  assert.ok(isPhone('+225 07 00 00 00 00')); assert.ok(!isPhone('12ab'));
});
