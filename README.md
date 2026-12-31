# Mixte-Tech : plateforme web du concours

Vitrine publique, inscription, équipes mixtes (2 filles + 2 garçons), test d'entrée en ligne, résultats, espace des délégués de campus et administration. HTML, CSS et JavaScript natif (sans framework, comme le décide D-51), avec Supabase pour la base, les règles d'accès et les fonctions serveur. Tout ce qui est utilisé est gratuit.

Le design suit les 18 maquettes des écrans clés ; les règles viennent du Dossier de cadrage v0.3, du Plan de sécurité v0.5 et du Plan de tests, de déploiement et de maintenance v0.3.

## Contenu du dossier

| Dossier | Rôle |
|---|---|
| `public/` | Le site prêt à publier (déjà construit) |
| `src/` | Les sources : pages, CSS, JavaScript par écran, configuration |
| `supabase/migrations/` | Base de données : schéma, règles d'accès (RLS), fonctions serveur, stockage (0001 à 0004) |
| `supabase/seed.sql`, `seed_demo.sql` | Données de référence ; questions de démonstration (projet de test seulement) |
| `supabase/functions/` | Fonction de purge des documents échus (facultative) |
| `tests/` | 20 tests de base de données (PostgreSQL réel), tests des règles, test de charge k6 |
| `docs/` | Déploiement, architecture, traçabilité, performance, points à confirmer, reprise |
| `data/` | Texte de la charte et questions de démonstration (source unique des seeds et du site) |

## Voir le site tout de suite (mode démonstration)

```bash
npm install
npm run build      # construit public/
npm run serve      # http://localhost:8080
```

Le mode démonstration garde les données dans votre navigateur et reproduit les mêmes règles que la base. Ouvrez `/app/#/connexion` : les boutons « Accès rapide » connectent une participante, un délégué, la super administratrice, etc. (mot de passe de tous les comptes : `demo-mixte-2026`). Pour tester l'inscription de bout en bout, créez un compte, puis cliquez sur « Démonstration : simuler le lien reçu par e-mail ».

Trois espaces : `/app/` (participants), `/delegue/` (délégués), `/admin/` (organisation, menus selon le rôle).

## Mettre en production

Suivez `docs/DEPLOIEMENT.md` (une quinzaine d'étapes, toutes gratuites). En bref : créer le projet Supabase, rejouer les 4 migrations puis `seed.sql`, régler l'authentification, créer le premier super administrateur en SQL, passer `public/config.js` en `mode: 'supabase'`, publier `public/` sur un hébergement statique gratuit.

## Tests

```bash
npm test          # base de données (PGlite, vrai PostgreSQL) + règles métier
npm run test:db   # base seule
```

Les tests de base rejouent la section 14 du Plan de sécurité : isolement entre participants, clés de réponse inaccessibles, mixité atomique, chronomètre serveur, journal d'audit immuable, tickets de documents, double authentification, etc.

## Ce qui reste à faire avant l'ouverture

Voir `docs/CONTENU-A-CONFIRMER.md` (texte officiel de la charte, dates, établissements, coordonnées, durées de conservation, avis juridique) et `docs/REPRISE.md` (ce qui n'a pas pu être vérifié ici : projet Supabase réel, vrais téléphones, test de charge).
