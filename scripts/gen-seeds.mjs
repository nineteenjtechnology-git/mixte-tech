// Génère supabase/seed.sql (référentiels + charte) et supabase/seed_demo.sql (projet de TEST seulement).
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const charter = JSON.parse(readFileSync(new URL('data/charter-v1.json', root), 'utf8'));
const questions = JSON.parse(readFileSync(new URL('data/demo-questions.json', root), 'utf8'));
const s = (v) => "'" + String(v).replace(/'/g, "''") + "'";

const seed = `-- Mixte-Tech : données de référence. Sans risque à rejouer.
-- Le canal de découverte et les niveaux sont des listes modifiables depuis l'administration.
insert into public.lookups (kind, code, label, position) values
  ('level', 'L1', 'Licence 1', 1), ('level', 'L2', 'Licence 2', 2), ('level', 'L3', 'Licence 3', 3),
  ('level', 'M1', 'Master 1', 4), ('level', 'M2', 'Master 2', 5), ('level', 'BTS', 'BTS ou équivalent', 6),
  ('level', 'AUTRE', 'Autre', 7),
  ('source', 'flyer', 'Un prospectus distribué sur mon campus', 1), ('source', 'delegate', 'Un délégué de mon université', 2),
  ('source', 'social', 'Les réseaux sociaux', 3), ('source', 'friend', 'Un ami ou un camarade', 4),
  ('source', 'teacher', 'Un enseignant', 5), ('source', 'other', 'Autre', 6)
on conflict (kind, code) do update set label = excluded.label, position = excluded.position;

-- Zone de la première édition (dossier de cadrage, 5.1) : les 13 communes du District d'Abidjan, plus Dabou,
-- Grand-Bassam et Jacqueville. La liste est un paramètre de l'édition, modifiable sans toucher au code.
insert into public.localities (name, is_eligible) values
  ('Abobo', true), ('Adjamé', true), ('Anyama', true), ('Attécoubé', true), ('Bingerville', true), ('Cocody', true),
  ('Koumassi', true), ('Marcory', true), ('Plateau', true), ('Port-Bouët', true), ('Songon', true),
  ('Treichville', true), ('Yopougon', true), ('Dabou', true), ('Grand-Bassam', true), ('Jacqueville', true)
on conflict (name) do update set is_eligible = excluded.is_eligible;

-- Universités partenaires validées (3.2). Complétez la liste proposée dans le formulaire depuis l'administration.
insert into public.institutions (name, short_name, is_partner, is_distance) values
  ('UVCI', 'UVCI', true, true), ('UPB', 'UPB', true, false), ('IIPEA', 'IIPEA', true, false), ('IUIA', 'IUIA', true, false)
on conflict (name) do update set is_partner = excluded.is_partner, is_distance = excluded.is_distance;

insert into public.editions (name, is_current) values ('Mixte-Tech, première édition', true) on conflict do nothing;

insert into public.charter_versions (version, title, summary, body, is_current)
values (${charter.version}, ${s(charter.title)},
  ${s(JSON.stringify({ intro: charter.intro, principles: charter.principles }))}::jsonb,
  ${s(charter.articles.map((a, i) => `Article ${i + 1}. ${a.title}\n${a.text}`).join('\n\n'))}, true)
on conflict (version) do nothing;
`;
writeFileSync(new URL('supabase/seed.sql', root), seed);

let demo = `-- Mixte-Tech : données de DÉMONSTRATION. À jouer sur le projet de TEST seulement, jamais en production.
insert into public.institutions (name, short_name) values
  ('Université de démonstration 1', 'Démo 1'), ('Université de démonstration 2', 'Démo 2'),
  ('École supérieure de démonstration', 'ESD') on conflict (name) do nothing;

do $$
declare q uuid; c uuid; k uuid;
begin
`;
for (const it of questions) {
  demo += `  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values (${s(it.q)}, ${s(it.cat)}, ${it.lvl}, ${it.lvl}, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;\n`;
  it.opts.forEach((o, i) => {
    demo += `  insert into public.question_choices (question_id, position, label) values (q, ${i + 1}, ${s(o)}) returning id into c;`;
    if (i === it.ok) demo += ' k := c;';
    demo += '\n';
  });
  demo += `  insert into public.question_keys (question_id, choice_id) values (q, k);\n`;
}
demo += `end $$;
`;
writeFileSync(new URL('supabase/seed_demo.sql', root), demo);
console.log('seed.sql et seed_demo.sql générés (' + questions.length + ' questions de démonstration)');
