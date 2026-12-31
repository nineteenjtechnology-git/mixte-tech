# Performance

Cible : téléphones modestes, connexions mobiles lentes et coupures.

## Mesures de cette livraison (compressées)

| Élément | Poids |
|---|---|
| Page d'accueil : HTML | 3 Ko |
| CSS (un seul fichier) | 6 Ko |
| JavaScript du site public | 2 Ko |
| Polices (3 fichiers WOFF2 : Fredoka 700, Nunito 400 et 700) | 48 Ko |
| Logo (WebP, 1x ou 2x) et image décorative | 8 à 20 Ko, 39 Ko |
| Espace participant : démarrage | 2 Ko, puis un module par écran (4 à 9 Ko) |
| Bibliothèque Supabase (production seulement) | 32 Ko |

## Ce qui est appliqué

* **Aucun framework** ; JavaScript découpé par espace et par écran, chargé à la demande ; scripts différés.
* **Polices auto-hébergées**, deux graisses par famille au plus, préchargées, `font-display: swap` avec polices de repli ajustées pour éviter le saut de mise en page.
* **Images** en WebP avec dimensions déclarées, image décorative à faible priorité, `srcset` pour le logo.
* **Cache** : fichiers à empreinte, mis en cache un an (`immutable`) ; HTML et `config.js` toujours revalidés.
* **Requêtes** : appels indépendants lancés en parallèle (`Promise.all`), profil mis en cache entre les écrans, recherche avec délai de 300 ms, listes paginées (25 à 30 lignes), colonnes ciblées sauf sur les vues d'administration.
* **Base** : index sur les recherches fréquentes (banque de questions, notifications, journal, tentatives, essais de codes), calcul des résultats en une requête.
* **Perçu** : squelettes de chargement après 140 ms, enregistrement de la réponse sans attendre, aucun saut de mise en page.
* **Mouvement** : transformations et opacité seulement, courbes d'accélération maison, `prefers-reduced-motion` respecté, aucune animation répétée.
* **Résilience du test** : file d'envoi avec reprises progressives, copie locale des réponses, chronomètre recalé sur le serveur.

## À mesurer sur appareil réel avant l'ouverture

Lighthouse mobile sur l'accueil et la page de connexion, téléphone Android d'entrée de gamme en 3G simulée, ouverture depuis un code QR et depuis un navigateur intégré (WhatsApp, Facebook, Instagram), puis le test de charge k6.
