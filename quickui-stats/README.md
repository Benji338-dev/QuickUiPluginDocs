# Statistiques QuickUi+

Le tableau de bord affiche les installations actives, les ouvertures du jour et celles du mois. La page se rafraîchit toutes les 10 secondes. Le jour et le mois suivent l’heure de Paris.

## Aperçu local

Depuis ce dossier, lancer `node preview.mjs` avec Node.js 24 ou ultérieur et ouvrir `http://127.0.0.1:8787`. L’aperçu utilise une base SQLite en mémoire qui repart de zéro à chaque lancement.

## Déploiement Cloudflare

1. Se connecter avec `npx wrangler login` et créer la base avec `npx wrangler d1 create quickui-stats`.
2. Reporter l’identifiant de la base dans `wrangler.jsonc`.
3. Initialiser la base avec `npx wrangler d1 execute quickui-stats --remote --file=schema.sql`.
4. Publier le site avec `npx wrangler deploy`, puis ouvrir l’adresse HTTPS affichée. Les compteurs sont publics sur cette adresse.

Pour déployer automatiquement depuis `Benji338-dev/QuickUiPluginDocs`, connecter le dépôt au Worker dans Cloudflare. Dans les réglages de build, choisir `main` comme branche de production, `quickui-stats` comme répertoire racine et `npx wrangler deploy` comme commande de déploiement. La base D1 doit être créée et initialisée avant le premier déploiement.

## Connexion du plugin

Le serveur attend les événements sur `POST /api/events` avec un corps JSON contenant `installation` (UUID persistant d’installation), `session` (UUID par ouverture), `type` (`open`, `heartbeat` ou `close`) et `sequence` (entier croissant qui commence à 1). `GET /api/stats` expose uniquement les compteurs agrégés. L’intégration Studio reste à autoriser pour le domaine HTTPS choisi.

Le serveur compte une seule ouverture par UUID de session. Une installation reste active si au moins une de ses sessions ouvertes a envoyé un événement dans les 90 dernières secondes. Une tâche quotidienne supprime les sessions dont le dernier événement date de plus de 45 jours. Un compteur public alimenté par des clients reste une estimation. Le serveur valide et limite les événements avant leur enregistrement.
