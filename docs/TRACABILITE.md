# Traçabilité : exigences, code, vérification

Légende : **Auto** = test automatique (`npm test`, parcours navigateur déroulé pendant la recette de cette livraison) ; **Manuel** = à contrôler avant l'ouverture, selon le Plan de tests ; **Config** = réglage Supabase ou hébergeur (voir `DEPLOIEMENT.md`).

## Dossier de cadrage v0.3

| Exigence | Implémentation | Vérification |
|---|---|---|
| Identité : violet #5B3FD0, vert #12805C, logo sans slogan ni « CI » | `src/css/main.css` (jetons), emblème seul sans fond | Visuel comparé aux 18 maquettes |
| 5.1 Éligibilité : zone de 16 localités nommées, règle UVCI (résidence seule) | `seed.sql`, `institutions.is_distance`, pages publiques ; liste modifiable dans Paramètres | Auto (base) |
| 5.1 Mineurs : simple déclaration, autorisation parentale pour les équipes retenues | profil, `register_document`, fiche PDF | Auto |
| 5.2 Mixité 2F + 2G atomique, dérogation tracée, cas limites | `join_team` (verrou de ligne), `team_exception`, essais limités | Auto (base, règles) |
| 5.2 Cycle de vie Brouillon, Complète, Soumise, Validée ou Refusée | `app.team_state`, `team_checks`, `selection_decisions` | Auto |
| 5.3 Espace d'équipe : membres, code, statut, notifications, annonces | `pages/team.js`, `notifications` | Auto (navigateur) |
| 5.4 Réglages verrouillés après ouverture, 2 h maximum, 1 à 3 tentatives | `activities_guard`, `save_activity` | Auto |
| 5.4 Tirage par niveau et catégorie, banque 3 fois plus grande | `start_attempt`, `publish_activity` | Auto |
| 5.4 Chronomètre serveur, sauvegarde à chaque réponse, clés jamais envoyées, soumission à l'expiration | `save_answer`, `finish_attempt`, `app.auto_submit_expired` | Auto |
| 5.4 Note d'équipe : moyenne des quatre, absent à 0, départage par la somme des durées (D-50) | `compute_results` | Auto (base, règles) |
| 5.4 Note finale : moyenne des tentatives (D-25) | `compute_results`, `my_results` | Auto (règles) |
| 5.4 Notes visibles après décision du comité | `my_results` (après publication) | Auto |
| 5.5 Retenues par le classement seul, vérifications éligibilité, charte, fraude (D-38) | `record_checks` puis `record_selection` (ordre du classement) | Auto |
| 5.6 Champs d'inscription, charte versionnée, droit à l'image séparé, pas de pièce d'identité à l'inscription | `profiles`, `charter_acceptances`, écrans 2 et 3 | Auto |
| 5.6 Justificatifs supprimés 6 mois après l'édition (à confirmer) | `documents.delete_after`, purge admin ou fonction Edge | Auto (purge) |
| 6 Les 8 rôles et leurs droits | `user_roles`, `app.has_role`, menus par rôle | Auto (base) |
| 8 Codes QR par délégué ou par université | `?ref=`, `profiles.referral`, `core/qr.js` | Auto (navigateur) |
| 11.4 Une équipe par édition, relecteur différent de l'auteur, réponses après l'heure de fin refusées | contraintes et fonctions | Auto |
| 11.5 Rôles en table séparée, journal en ajout seul, essais limités, secrets côté serveur | RLS, `audit_log` immuable, `join_team` | Auto |

## Plan de sécurité v0.5

| Mesure | Où | Vérification |
|---|---|---|
| Deviner un code d'équipe : code aléatoire, essais limités, message neutre | `app.new_team_code`, `join_team` | Auto |
| Lire les clés avant de répondre ; notation côté serveur | `question_keys`, `finish_attempt` | Auto |
| Horloge du téléphone ; soumission après l'expiration | `attempts.ends_at` (serveur) | Auto |
| Se donner un rôle administrateur | table des rôles sans écriture, `set_user_role` réservé | Auto |
| Lecture croisée entre participants | RLS partout, vues à droits de l'appelant | Auto (test « structure » : RLS sur toutes les tables) |
| Robots à l'inscription | e-mail vérifié, Turnstile | Config |
| Clé d'administration jamais dans l'application | seule la clé anon est lue (`config.js`) | Manuel |
| Compte administrateur compromis | TOTP obligatoire (aal2 contrôlé par la base), comptes nominatifs, déconnexion après 30 min, journal | Auto (base), Manuel (TOTP réel) |
| Code malveillant dans un nom ou une annonce | DOM sans `innerHTML`, CSP stricte | Auto (navigateur sous CSP de production) |
| Fichiers : types PDF, JPEG, PNG, taille, dépôt privé, noms générés | bucket, `register_document`, tickets de 5 minutes | Auto |
| Autorisations par rôle (section 5), règles transversales | politiques et fonctions | Auto (visiteur, A contre B, délégué, Responsable des activités, auditeur, administrateur) |
| CNI et carte CMU : jamais dans une liste ni un export | vue `admin_documents` | Auto |
| Journal : qui, quoi, quand ; aucune modification ni suppression, super administrateurs compris | `audit_log` + déclencheurs | Auto |
| En-têtes de sécurité, CSP, pas de données sensibles hors session | `_headers`, `firebase.json` | Auto (parcours sous CSP) |
| Sauvegardes, restauration, rotation des clés, revue des rôles | procédures | Manuel (voir `DEPLOIEMENT.md`) |
| Alertes (échecs de connexion, rafales de codes, erreurs le jour du test) | non codées ici | À configurer (journaux Supabase) |

## Plan de tests : scénarios critiques

| Scénarios | Couverture |
|---|---|
| 1 à 4 inscription, Google bloqué, charte obligatoire | Navigateur (inscription, charte) ; Google et e-mail réels : Manuel |
| 5 à 10 équipes (3e fille, 5e membre, dernière place, essais, clôture) | Auto (base) ; concurrence réelle : verrou `for update`, à rejouer avec k6 |
| 11 à 16 test, coupure, heure fausse, expiration, soumission de secours | Auto (base) ; coupure réseau réelle : Manuel |
| 17 à 21 absent, égalité, rattrapage, notes avant et après publication | Auto |
| 22 à 23, 27 documents mineur, CNI, suppression | Auto (base) |
| 24, 25 tableaux du délégué et du Responsable des activités | Auto |
| 26 import avec auteur égal relecteur | Auto |
| 28 à 30 retrait d'un membre, page d'administration | Auto |
| Charge 100 connexions, 2 s à 95 % | Script `tests/load/k6-test-entree.js` fourni, à lancer sur le projet de test |
| Appareils, 3G, lecteur d'écran, texte à 200 % | Manuel |
