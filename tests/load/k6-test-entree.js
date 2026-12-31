// Test de charge du test d'entrée (Plan de tests, section 6) : 100 participants fictifs démarrent ensemble, répondent avec des pauses, puis soumettent.
// Outil gratuit : k6 (https://k6.io). À lancer contre le PROJET DE TEST configuré comme la production, jamais contre la production.
//   k6 run -e SUPABASE_URL=https://xxx.supabase.co -e SUPABASE_ANON_KEY=... -e TEST_PASSWORD=... -e ACTIVITY_ID=<uuid> tests/load/k6-test-entree.js
// Prérequis : comptes participant001 à participant100 @test.mixte-tech.local (profil complet, charte acceptée), activité publiée et ouverte.
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: { entree: { executor: 'per-vu-iterations', vus: 100, iterations: 1, maxDuration: '15m' } },
  thresholds: { 'http_req_duration{name:save_answer}': ['p(95)<2000'], http_req_failed: ['rate<0.01'] },   // cibles validées : 2 s à 95 %, aucune erreur bloquante
};
const { SUPABASE_URL: URL, SUPABASE_ANON_KEY: KEY, TEST_PASSWORD: PWD, ACTIVITY_ID: ACT } = __ENV;
const json = { 'Content-Type': 'application/json', apikey: KEY };

export default function () {
  const email = `participant${String(__VU).padStart(3, '0')}@test.mixte-tech.local`;
  const login = http.post(`${URL}/auth/v1/token?grant_type=password`, JSON.stringify({ email, password: PWD }), { headers: json });
  check(login, { connexion: (r) => r.status === 200 });
  const h = { ...json, Authorization: `Bearer ${login.json('access_token')}` };
  const rpc = (fn, body, name) => http.post(`${URL}/rest/v1/rpc/${fn}`, JSON.stringify(body), { headers: h, tags: { name: name || fn } });
  const start = rpc('start_attempt', { p_activity: ACT });
  check(start, { démarrage: (r) => r.status === 200 });
  const attempt = start.json();
  for (const q of attempt.questions) {
    sleep(2 + Math.random() * 6);                                           // pause réaliste de lecture
    const choice = q.choices[Math.floor(Math.random() * q.choices.length)].id;
    check(rpc('save_answer', { p_attempt: attempt.id, p_question: q.id, p_choice: choice }, 'save_answer'), { enregistrée: (r) => r.json('ok') === true });
  }
  check(rpc('submit_attempt', { p_attempt: attempt.id }), { soumise: (r) => r.status === 200 });
}
