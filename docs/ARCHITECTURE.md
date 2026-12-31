# Architecture

## Vue d'ensemble

```
Navigateur                                   Supabase (projet de test, projet de production)
 pages publiques statiques  ---------------->  (aucun appel, sauf calendrier et annonces publics)
 /app/      participants  ──┐
 /delegue/  délégués        ├─ supabase-js ─>  Auth (e-mail, Google, TOTP)   Postgres + RLS + fonctions SECURITY DEFINER
 /admin/    organisation  ──┘                  Stockage privé (documents)    pg_cron (soumission automatique)
```

* **Aucun framework** (D-51) : un module par écran, un module partagé pour l'accès aux données (`src/js/api/`). Le DOM est construit sans `innerHTML` : tout texte d'utilisateur reste du texte (Plan de sécurité, 9).
* **Deux implémentations de la même interface** : `api/supabase.js` (production) et `api/demo.js` (données locales). Les règles de `api/rules.js` sont celles des fonctions SQL ; elles sont testées des deux côtés.
* **La sécurité est dans la base**, jamais dans l'interface seule : RLS sur toutes les tables, écritures sensibles uniquement par fonctions `SECURITY DEFINER` qui vérifient l'appelant, journal d'audit en ajout seul.
* **Découpage du JavaScript** : le site public pèse 2 Ko de JS ; la bibliothèque Supabase (32 Ko compressés) n'est chargée qu'en production et seulement dans les espaces connectés ; chaque écran est un module chargé à la demande.

## Base de données (supabase/migrations)

| Fichier | Contenu |
|---|---|
| `0001_schema.sql` | Types, tables (toutes les tables métier portent l'identifiant d'édition quand c'est pertinent), fonctions d'aide, déclencheurs (profil, activité, audit) |
| `0002_policies.sql` | Droits minimaux, RLS partout, politiques par rôle, vues à droits de l'appelant |
| `0003_functions.sql` | Équipes, test d'entrée, résultats, sélection, documents, caravane, administration |
| `0004_storage_jobs.sql` | Dépôt privé `documents`, tickets d'accès, tâche planifiée |

Cycle de vie d'une équipe, calculé : Brouillon (moins de 4), Complète (4 membres), Soumise (au complet et verrouillée à la clôture). Validée ou Refusée se lit dans la décision du comité (D-38).

## Le test d'entrée, de bout en bout

1. `start_attempt` : le serveur contrôle le créneau, le nombre de tentatives, tire les questions par niveau et catégorie et calcule l'heure de fin.
2. `save_answer` à chaque réponse : refusé si l'heure de fin est passée (la tentative est alors soumise automatiquement). Les clés de réponse ne quittent jamais la base.
3. Le client garde un chronomètre recalé sur l'heure du serveur, une file d'envoi avec reprises (2 s, 4 s, jusqu'à 30 s) et une copie locale des réponses pour survivre à une coupure.
4. `submit_attempt` ou expiration : `finish_attempt` note côté serveur. `auto_submit_expired` rattrape avant le calcul des notes, à la publication, et chaque minute si `pg_cron` est actif.
5. `compute_results` : moyenne des tentatives de chaque personne, moyenne d'équipe sur la taille d'équipe (un absent compte 0), départage par la somme des durées (durée maximale pour un absent).
6. `record_checks` (Responsable des inscriptions ou administration) puis `record_selection` (administration), dans l'ordre du classement.

## Choix à connaître

* Un participant voit la note de l'équipe et son rang, jamais les notes de ses coéquipiers (Plan de sécurité, 5).
* Les interdictions de copier-coller, impression et capture d'écran sont des règles sanctionnables ; le navigateur ne peut pas les empêcher sur téléphone (Dossier de cadrage, 10). L'interface décourage et enregistre quelques signaux (sortie de page, copie) dans `attempt_events`.
* Multi-éditions : les équipes, activités, questions, documents, annonces et caravane portent l'identifiant d'édition ; le compte et le profil sont communs aux éditions (à reprendre pour une 2e édition).
