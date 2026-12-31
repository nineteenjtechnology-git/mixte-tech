# Points à confirmer avant l'ouverture

Les textes marqués « version de travail » ont été rédigés à partir des documents du projet et ne valent pas avis juridique.

## À fournir ou valider par le commanditaire
1. **Texte officiel de la charte d'égalité** (Dossier de cadrage, 9 : texte fourni, titre de l'article 4 incomplet). La version actuelle (`data/charter-v1.json`) reprend les cinq principes des maquettes et suit la numérotation citée par les documents (article 7 signalement, article 8 droits sur les données). Une nouvelle version se publie en ajoutant une ligne dans `charter_versions`.
2. **Règlement** (`src/pages/reglement.html`), **confidentialité** et **mentions légales** : relecture par le comité et par un professionnel (loi n° 2013-450 citée par le Plan de sécurité).
3. **Dates** : ouverture et clôture des inscriptions, test d'entrée, rattrapage, résultats, formation, panels (Paramètres, Activités, `config.js`).
4. **Coordonnées de l'organisation** (`config.js`, `organizer`) : nom, e-mail, téléphone, WhatsApp, adresse.
5. **Établissements du formulaire** : seules les 4 universités partenaires (UVCI, UPB, IIPEA, IUIA) sont préchargées ; la liste complète est à saisir dans Paramètres. Le Plan de tests parle de 14 délégués : nombre de partenaires à confirmer.
6. **Localités** : le dossier annonce 17 localités mais en nomme 16 (13 communes, Dabou, Grand-Bassam, Jacqueville). Les 16 sont chargées ; ajoutez la 17e dans Paramètres.
7. **Canal de découverte** : liste proposée (prospectus, délégué, réseaux sociaux, ami, enseignant, autre), modifiable dans la table `lookups`.
8. **Conservation** : justificatifs 6 mois après l'édition (à confirmer) ; durée des profils et des tentatives à décider.
9. **Procédure et outil** d'accès, de correction et de suppression des données (article 8) : aujourd'hui par écrit à l'organisation ; lot à choisir. Même chose pour le formulaire de signalement confidentiel (article 7).
10. **Règle en cas de panne le jour du test** (prolonger ou reprogrammer), à écrire avec les organisateurs et annoncer dans les consignes.
11. **Durée du test et nombre de questions** : réglés par activité (maquette : 1 h) ; composition 3 faciles, 2 moyennes, 1 difficile proposée seulement dans la démonstration.
12. **Départage d'un absent** : durée maximale (proposition du Dossier de cadrage, à confirmer).

## Techniques
* Google (identifiants OAuth), Turnstile, SMTP et authentification du domaine d'envoi : à configurer.
* Limites réelles du plan Supabase choisi (connexions simultanées, e-mails, fonctions) : à relever dans la documentation officielle avant le test de charge.
* Hébergement des pages publiques et outil de contrôle de disponibilité : à choisir (gratuits proposés).
* Seuil de majorité : 18 ans, paramètre d'édition ; le libellé « J'ai moins de 18 ans » est dans l'interface.
