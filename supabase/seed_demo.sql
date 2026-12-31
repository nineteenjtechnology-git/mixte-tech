-- Mixte-Tech : données de DÉMONSTRATION. À jouer sur le projet de TEST seulement, jamais en production.
insert into public.institutions (name, short_name) values
  ('Université de démonstration 1', 'Démo 1'), ('Université de démonstration 2', 'Démo 2'),
  ('École supérieure de démonstration', 'ESD') on conflict (name) do nothing;

do $$
declare q uuid; c uuid; k uuid;
begin
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Quelle est la suite logique : 2, 4, 6, 8, … ?', 'logic', 1, 1, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, '9') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, '10') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 3, '12') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, '14') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Tous les chats sont des animaux et Minou est un chat. Minou est donc :', 'logic', 1, 1, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, 'une plante') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, 'un oiseau') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, 'un animal') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 4, 'on ne peut pas savoir') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Quel nombre complète la suite : 5, 10, 15, 20, … ?', 'logic', 1, 1, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, '22') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, '25') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 3, '30') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, '35') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Je suis un nombre pair, plus grand que 7, plus petit que 11 et divisible par 5. Qui suis-je ?', 'logic', 1, 1, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, '8') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, '9') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, '10') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 4, '11') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Que signifie le sigle USB ?', 'digital', 1, 1, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, 'United System Box') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, 'Universal Serial Bus') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 3, 'Unique Storage Block') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, 'Ultra Speed Broadband') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Quel est le rôle principal d’un navigateur web ?', 'digital', 1, 1, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, 'Écrire des documents') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, 'Réparer un ordinateur') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, 'Envoyer des SMS') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, 'Afficher des pages web') returning id into c; k := c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Parmi ces éléments, lequel est un système d’exploitation ?', 'digital', 1, 1, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, 'Gmail') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, 'Android') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 3, 'WhatsApp') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, 'Facebook') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Un mot de passe solide contient :', 'digital', 1, 1, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, 'Votre prénom') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, 'La suite 123456') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, 'Des lettres, des chiffres et des symboles') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 4, 'Votre date de naissance') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Combien de bits y a-t-il dans un octet ?', 'digital', 1, 1, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, '4') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, '8') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 3, '16') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, '32') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Quelle est la capitale politique de la Côte d’Ivoire ?', 'general', 1, 1, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, 'Abidjan') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, 'Bouaké') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, 'San-Pédro') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, 'Yamoussoukro') returning id into c; k := c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Quel océan borde le sud de la Côte d’Ivoire ?', 'general', 1, 1, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, 'L’océan Atlantique') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 2, 'L’océan Indien') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, 'L’océan Pacifique') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, 'L’océan Arctique') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Quelle monnaie est utilisée en Côte d’Ivoire ?', 'general', 1, 1, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, 'Le naira') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, 'Le franc CFA') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 3, 'Le cedi') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, 'Le dirham') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Combien de côtés compte un hexagone ?', 'general', 1, 1, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, '5') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, '6') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 3, '7') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, '8') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Quelle est la suite logique : 3, 6, 12, 24, … ?', 'logic', 2, 2, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, '36') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, '42') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, '48') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 4, '60') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Awa a 3 frères et chaque frère a 2 sœurs. Combien y a-t-il de filles dans la famille ?', 'logic', 2, 2, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, '1') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, '2') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 3, '3') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, '4') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Une montre retarde de 5 minutes chaque heure. Réglée à midi, que marque-t-elle quand il est réellement 15 h ?', 'logic', 2, 2, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, '14 h 30') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, '14 h 45') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 3, '14 h 55') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, '15 h 15') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Que fait un pare-feu (firewall) ?', 'digital', 2, 2, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, 'Il accélère la connexion') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, 'Il filtre le trafic réseau entrant et sortant') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 3, 'Il stocke les mots de passe en clair') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, 'Il remplace l’antivirus') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Que désigne l’hameçonnage (phishing) ?', 'digital', 2, 2, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, 'Une panne de batterie') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, 'Une mise à jour automatique') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, 'Un faux message destiné à voler des informations') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 4, 'Une sauvegarde en ligne') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Quel protocole sécurise la navigation web (le petit cadenas) ?', 'digital', 2, 2, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, 'HTTP') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, 'FTP') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, 'HTTPS') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 4, 'SMTP') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Qui a écrit « Les Soleils des indépendances » ?', 'general', 2, 2, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, 'Ahmadou Kourouma') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 2, 'Bernard Dadié') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, 'Léopold Sédar Senghor') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, 'Aimé Césaire') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('En quelle année la Côte d’Ivoire est-elle devenue indépendante ?', 'general', 2, 2, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, '1957') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, '1958') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, '1960') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 4, '1963') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Quel est le plus long fleuve d’Afrique ?', 'general', 2, 2, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, 'Le Congo') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, 'Le Niger') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, 'Le Zambèze') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, 'Le Nil') returning id into c; k := c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Quel nombre suit dans la suite : 1, 1, 2, 3, 5, 8, 13, … ?', 'logic', 3, 3, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, '18') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, '20') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, '21') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 4, '26') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Dans une course, vous doublez le deuxième coureur. Quelle est alors votre position ?', 'logic', 3, 3, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, 'Première') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, 'Deuxième') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 3, 'Troisième') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, 'Impossible à dire') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Un escargot monte de 3 m le jour et redescend de 2 m la nuit dans un puits de 10 m. En combien de jours sort-il ?', 'logic', 3, 3, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, '7 jours') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, '8 jours') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 3, '10 jours') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, '11 jours') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Combien de valeurs différentes peut-on représenter avec 4 bits ?', 'digital', 3, 3, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, '8') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, '12') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, '16') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 4, '32') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Quel est le résultat de 5 + 3 écrit en binaire ?', 'digital', 3, 3, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, '0111') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, '1000') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 3, '1010') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, '1100') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Combien de bits compte une adresse IPv4 comme 192.168.1.10 ?', 'digital', 3, 3, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, '16') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, '24') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, '32') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 4, '64') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Quel est le symbole chimique de l’or ?', 'general', 3, 3, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, 'Or') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, 'Ag') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 3, 'Fe') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, 'Au') returning id into c; k := c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
  insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
    values ('Quelle est la superficie approximative de la Côte d’Ivoire ?', 'general', 3, 3, 'approved', 'Équipe pédagogique (démo)', 'Relecteur (démo)', now()) returning id into q;
  insert into public.question_choices (question_id, position, label) values (q, 1, '120 000 km²') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 2, '322 000 km²') returning id into c; k := c;
  insert into public.question_choices (question_id, position, label) values (q, 3, '580 000 km²') returning id into c;
  insert into public.question_choices (question_id, position, label) values (q, 4, '1 200 000 km²') returning id into c;
  insert into public.question_keys (question_id, choice_id) values (q, k);
end $$;
