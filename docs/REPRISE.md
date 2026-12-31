# Reprise du projet

## État
Livré : site public (accueil, concours, participer, calendrier, FAQ, règlement, charte, confidentialité, mentions légales, fiche parentale, 404), espace participant (18 maquettes), espace délégué, administration complète, base de données Supabase testée sur PostgreSQL réel, mode démonstration, documentation, test de charge k6.

Vérifié ici : 20 tests de base de données, 8 tests de règles, parcours navigateur complet (inscription, équipe, test, administration, délégué) sous les en-têtes de sécurité de production, audit SEO sans remarque.

## Non vérifié ici (à faire en premier)
1. Un vrai projet Supabase : connexion e-mail et Google, CAPTCHA, double authentification, envoi des e-mails, stockage des documents, `pg_cron`.
2. Vrais téléphones et réseaux lents ; lecteur d'écran ; Lighthouse mobile.
3. Test de charge (100 connexions) sur le projet de test.
4. Les écrans d'administration n'ont pas de maquette pour Annonces, Journal, Caravane, Paramètres, Accès et rôles : ils reprennent le système de design.

## Pour continuer
* Sources dans `src/`, `npm run build` régénère `public/`.
* Une règle métier se change à deux endroits : la fonction SQL (`supabase/migrations`) et `src/js/api/rules.js` (mode démonstration), avec les tests dans `tests/`.
* Les changements de base se font par nouvelles migrations numérotées (0005, ...), jamais à la main en production.
* Idées reportées : tableau de suivi de l'avancement du test pour le Responsable des activités (la vue `attempt_progress` existe), alertes de sécurité, export CSV.
