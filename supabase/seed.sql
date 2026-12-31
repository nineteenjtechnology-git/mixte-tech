-- Mixte-Tech : données de référence. Sans risque à rejouer.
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
values (1, 'Charte d’égalité',
  '{"intro":"Mixte-Tech réunit filles et garçons autour du numérique, quelle que soit leur filière. La charte repose sur cinq principes :","principles":["égalité de traitement","non-discrimination","mixité","respect","responsabilité partagée"]}'::jsonb,
  'Article 1. Objet
La présente charte fixe les engagements de toute personne qui participe à Mixte-Tech, le concours d’innovation numérique des étudiants d’Abidjan et de ses environs.

Article 2. Égalité de traitement
Toutes les équipes passent les mêmes épreuves, avec les mêmes règles et le même barème. Aucune personne n’est avantagée ou désavantagée en raison de son genre, de sa filière ou de son établissement.

Article 3. Non-discrimination
Aucune discrimination n’est tolérée, qu’elle soit fondée sur le genre, l’origine, la religion, le handicap, la situation sociale ou la filière d’études.

Article 4. Mixité
Chaque équipe compte quatre membres : deux filles et deux garçons. Cette règle est la même pour toutes les équipes et elle est contrôlée par la plateforme.

Article 5. Respect
Les participantes et participants se traitent avec courtoisie, en ligne comme en présentiel. Les propos ou comportements humiliants, le harcèlement et les menaces sont interdits.

Article 6. Responsabilité partagée
Chaque membre contribue à son équipe et répond de ses actes. Le test d’entrée se passe seul(e) et sans aide. La fraude, l’usurpation d’identité et les fausses informations peuvent conduire à l’exclusion de l’équipe.

Article 7. Signalement et sanctions
Toute personne peut signaler un manquement à l’organisation, qui traite le signalement de façon confidentielle. Les sanctions sont graduées, de l’avertissement à l’exclusion.

Article 8. Données personnelles et droit à l’image
Les données collectées se limitent à ce qui est nécessaire au concours et ne sont accessibles qu’aux personnes habilitées. Vous pouvez demander l’accès à vos données, leur correction ou leur suppression en écrivant à l’organisation. L’autorisation de publier des photos et des vidéos où vous apparaissez est facultative : vous pouvez participer sans la donner.

Article 9. Acceptation
L’acceptation de la charte est obligatoire pour s’inscrire. Elle est enregistrée avec la date et la version acceptée.', true)
on conflict (version) do nothing;
