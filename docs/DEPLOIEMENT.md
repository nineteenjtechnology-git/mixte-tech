# Déploiement (tout en gratuit)

Le Dossier de cadrage recommande le plan Pro de Supabase pour la production (sauvegardes quotidiennes, pas de mise en pause). Tout ce qui suit fonctionne aussi sur le plan gratuit, avec ses limites : mise en pause après une semaine d'inactivité et pas de sauvegarde quotidienne automatique. Voir les étapes 10 et 11.

## 1. Deux projets Supabase
Créez `mixte-tech-test` (données factices seulement) et `mixte-tech-prod`. Ne copiez jamais la production dans le test.

## 2. Base de données
Dans l'éditeur SQL (ou avec la CLI : `supabase link`, `supabase db push`), exécutez dans l'ordre :
1. `supabase/migrations/0001_schema.sql`, `0002_policies.sql`, `0003_functions.sql`, `0004_storage_jobs.sql`
2. `supabase/seed.sql` (référentiels, 16 localités, 4 universités partenaires, charte v1)
3. Projet de TEST uniquement : `supabase/seed_demo.sql` et `alter database postgres set app.mfa_optional = 'on';` (permet de tester sans application d'authentification). **Jamais en production.**

Réglages : *Database > Extensions* : activer `pg_cron` (soumission automatique chaque minute). *Settings > API > Exposed schemas* : laisser `public` seulement (le schéma `app` ne doit pas être exposé).

## 3. Authentification (Authentication)
* **URL Configuration** : Site URL `https://votre-domaine/app/` ; liste fermée des Redirect URLs : `https://votre-domaine/app/` et rien d'autre.
* **Email** : confirmation obligatoire activée ; longueur minimale du mot de passe 10 ; protection contre les mots de passe compromis si votre plan la propose.
* **Google** : créez un identifiant OAuth (Google Cloud Console), URI de redirection `https://<réf>.supabase.co/auth/v1/callback`, puis saisissez l'identifiant et le secret dans Supabase.
* **CAPTCHA** : créez un site Cloudflare Turnstile (gratuit), mettez la clé secrète dans Supabase (*Attack Protection*) et la clé de site dans `config.js` (`turnstileSiteKey`).
* **SMTP personnalisé** : l'envoi intégré est limité. Utilisez un service d'e-mail transactionnel avec offre gratuite (vérifiez ses limites actuelles). Authentifiez le domaine d'envoi (SPF, DKIM, DMARC) et testez la réception chez les principaux fournisseurs avant l'ouverture (Plan de tests, lot 1). Adaptez les modèles d'e-mail en français.
* **Multi-factor** : TOTP activé. Les rôles administratifs doivent l'utiliser : la base refuse leurs requêtes sans niveau aal2.
* **Sessions** : si votre plan le permet, limitez la durée de session des administrateurs ; en plus, l'interface déconnecte après 30 minutes d'inactivité.

## 4. Stockage
La migration 0004 crée le dépôt privé `documents` (PDF, JPEG, PNG, 5 Mo). Si vous changez la taille, modifiez aussi `maxUploadMb` dans `config.js`.

## 5. Premiers rôles
Après avoir créé votre compte sur le site, passez-vous super administrateur (éditeur SQL, une seule fois) :
```sql
update public.user_roles set role = 'super_admin' where user_id = (select id from auth.users where email = 'vous@exemple.com');
```
Au premier passage sur `/admin/`, l'interface vous demande d'activer la double authentification. Ensuite, utilisez **Accès et rôles** : second super administrateur, Responsable des inscriptions, des activités, du contenu, auditeurs. Les délégués (un binôme fille-garçon par université partenaire) reçoivent le rôle Délégué avec leur université.

## 6. Paramétrer l'édition (menu Paramètres)
Dates d'ouverture et de clôture des inscriptions, nombre d'équipes retenues (10), conservation des justificatifs (6 mois, à confirmer), fin d'édition, liste des établissements proposés, localités éligibles. Le texte de la charte est dans `data/charter-v1.json` : remplacez-le par le texte officiel, puis `npm run build` et rejouez `node scripts/gen-seeds.mjs` (nouvelle version de charte, voir `docs/CONTENU-A-CONFIRMER.md`).

## 7. Banque de questions
Importez un fichier JSON (format dans l'écran d'import, auteur et relecteur différents) ou saisissez et relisez dans l'application. Avant de publier le test : au moins trois fois le nombre de questions tirées pour chaque niveau.

## 8. Publier le site
```bash
SITE_URL=https://votre-domaine npm run build
```
Publiez le contenu de `public/` sur un hébergement statique gratuit : Firebase Hosting (`firebase.json` fourni), Cloudflare Pages ou Netlify (fichier `_headers` fourni). GitHub Pages ne permet pas les en-têtes de sécurité : à éviter. Éditez ensuite `public/config.js` : `mode: 'supabase'`, `supabaseUrl`, `supabaseAnonKey` (clé **anon** seulement), `turnstileSiteKey`, coordonnées de l'organisation, panels et prospectus. Ce fichier n'est pas compilé : on le modifie sans reconstruire.

La politique de contenu (CSP) n'autorise que le site lui-même, Supabase (`*.supabase.co`) et Turnstile. Si vous utilisez un domaine personnalisé pour Supabase, ajoutez-le dans `connect-src`.

## 9. Codes QR
*Caravane* (administration) : un code QR par université pour les prospectus ; chaque délégué a le sien dans son espace. L'origine est gardée dans le profil, sans autre donnée.

## 10. Sauvegardes (plan gratuit)
Exportez chaque semaine et avant chaque événement clé (ouverture des inscriptions, test d'entrée, publication des résultats) : `supabase db dump --linked -f sauvegarde.sql`, stockée chiffrée hors plateforme, avec la même durée de conservation que les données. Testez une restauration sur le projet de test avant la production. Pour éviter la mise en pause du plan gratuit, ouvrez le projet régulièrement ou planifiez un appel gratuit hebdomadaire (par exemple une tâche GitHub Actions).

## 11. Suppression automatique des justificatifs
Soit le bouton **Supprimer les documents échus** (Documents, administrateur), soit la fonction `supabase/functions/purge-documents` planifiée chaque jour. La suppression des fichiers passe par l'API de stockage : Supabase interdit de les supprimer en SQL.

## 12. Avant d'ouvrir chaque lot
Rejouez les scénarios du Plan de tests (section 4 et 10), le test de charge `tests/load/k6-test-entree.js` sur le projet de test configuré comme la production, et la répétition générale deux semaines avant le vrai test. La correspondance exigences, code et tests est dans `docs/TRACABILITE.md`.
